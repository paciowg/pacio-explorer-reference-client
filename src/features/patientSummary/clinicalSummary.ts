/** Selects readable Patient/$everything summaries and enriches clinical entries for shared expansion. */
import type {
  AllergyIntolerance,
  Bundle,
  Coding,
  Condition,
  DocumentReference,
  MedicationStatement,
  Observation,
  Quantity,
  QuestionnaireResponse,
  Resource,
} from 'fhir/r4'
import type { ClinicalListItem, SelectableClinicalListItem } from '../../components/clinicalTypes'
import { createBundleIndex } from '../../lib/fhir/bundleIndex'
import { samePatient } from '../../lib/fhir/destinationPatient'
import {
  formatDate,
  getCodeableConceptText,
  placeholderValue,
} from '../../lib/fhir/formatters'
import { buildResourceDetailModel, type ResolveResourceReference } from '../../lib/fhir/resourceDetails'
import { getSimpleResourceDisplay } from '../../lib/fhir/resourceDisplay'
import { getTocDocuments } from '../transitionsOfCare/tocModel'
import { compareClinicalDatesDesc } from '../../lib/dateTime'

// This reference client intentionally recognizes a small explicit LOINC subset rather than
// attempting terminology expansion in the browser.
const BLOOD_PRESSURE_PANEL_CODES = new Set(['85354-9'])
const SYSTOLIC_BP_CODES = new Set(['8480-6'])
const DIASTOLIC_BP_CODES = new Set(['8462-4'])
const HEART_RATE_CODES = new Set(['8867-4'])
const RESPIRATORY_RATE_CODES = new Set(['9279-1'])
const BODY_TEMPERATURE_CODES = new Set(['8310-5'])
const OXYGEN_SATURATION_CODES = new Set(['2708-6', '59408-5'])
const ADVANCE_DIRECTIVE_CATEGORY_CODES = new Set(['42348-3'])
const ADVANCE_DIRECTIVE_DESCRIPTION_MAX_LENGTH = 120

export type ClinicalSummary = {
  activeProblems: ClinicalListItem[]
  currentMedications: ClinicalListItem[]
  knownAllergies: ClinicalListItem[]
  mostRecentVitals: ClinicalListItem[]
  advanceDirectives: SelectableClinicalListItem[]
  transitionOfCares: SelectableClinicalListItem[]
}

export function buildClinicalSummary(bundle: Bundle | null): ClinicalSummary {
  const resolve = bundle ? createBundleIndex(bundle).resolve : undefined
  return {
    activeProblems: getActiveProblems(bundle, resolve),
    currentMedications: getCurrentMedications(bundle, resolve),
    knownAllergies: getKnownAllergies(bundle, resolve),
    mostRecentVitals: getMostRecentVitals(bundle, resolve),
    advanceDirectives: getAdvanceDirectives(bundle),
    transitionOfCares: getTocDocuments(bundle),
  }
}

function withDetails(
  item: ClinicalListItem,
  resource: Resource,
  resolve?: ResolveResourceReference,
): ClinicalListItem {
  const details = buildResourceDetailModel(resource, resolve)
  const collapsedValues = new Set([item.title, item.secondaryText, item.dateValue].filter(Boolean))
  const hasAdditionalDetails = details?.groups.some((detailGroup) =>
    detailGroup.fields.some((detailField) =>
      detailField.values.some((value) => !collapsedValues.has(value)))) ?? false
  return { ...item, resource, details: hasAdditionalDetails ? details : null }
}

function getBundleResources<T extends Resource>(
  bundle: Bundle | null,
  resourceType: string,
): T[] {
  return (
    bundle?.entry
      ?.map((entry) => entry.resource)
      .filter((resource): resource is T => resource?.resourceType === resourceType) ?? []
  )
}

export function getPatientQuestionnaireResponses(bundle: Bundle | null, patientId: string, baseUrl: string): ClinicalListItem[] {
  if (!bundle || !patientId) return []
  const { resolve } = createBundleIndex(bundle, baseUrl)
  return getBundleResources<QuestionnaireResponse>(bundle, 'QuestionnaireResponse')
    .filter((response) => {
      const subject = response.subject?.reference
      if (samePatient(baseUrl, patientId, subject)) return true
      const patient = resolve(subject)
      return patient?.resourceType === 'Patient' && patient.id === patientId
    })
    .sort((a, b) => compareClinicalDatesDesc(a.authored, b.authored, a.meta?.lastUpdated, b.meta?.lastUpdated))
    .map((response) => withDetails({
      title: getSimpleResourceDisplay(response),
      secondaryText: response.status,
      dateLabel: response.authored ? 'Authored' : undefined,
      dateValue: response.authored ? formatDate(response.authored) : undefined,
    }, response, resolve))
}

function getActiveProblems(bundle: Bundle | null, resolve?: ResolveResourceReference): ClinicalListItem[] {
  return getBundleResources<Condition>(bundle, 'Condition')
    .filter((condition) => {
      const status = condition.clinicalStatus?.coding?.[0]?.code
      // Missing status is retained so incomplete example data remains visible.
      return !status || ['active', 'recurrence', 'relapse'].includes(status)
    })
    .sort((a, b) =>
      compareClinicalDatesDesc(
        a.onsetDateTime || a.recordedDate,
        b.onsetDateTime || b.recordedDate,
        a.meta?.lastUpdated,
        b.meta?.lastUpdated,
      ),
    )
    .map((condition) => {
      const rawDateValue = condition.onsetDateTime || condition.recordedDate

      return withDetails({
        title: getSimpleResourceDisplay(condition),
        dateLabel: condition.onsetDateTime ? 'Onset' : condition.recordedDate ? 'Recorded' : undefined,
        dateValue: rawDateValue ? formatDate(rawDateValue) : undefined,
      }, condition, resolve)
    })
}

function getCurrentMedications(bundle: Bundle | null, resolve?: ResolveResourceReference): ClinicalListItem[] {
  return getBundleResources<MedicationStatement>(bundle, 'MedicationStatement')
    .sort((a, b) =>
      compareClinicalDatesDesc(
        a.dateAsserted || a.effectiveDateTime || a.effectivePeriod?.start,
        b.dateAsserted || b.effectiveDateTime || b.effectivePeriod?.start,
        a.meta?.lastUpdated,
        b.meta?.lastUpdated,
      ),
    )
    .map((statement) => {
      const rawDateValue =
        statement.dateAsserted ||
        statement.effectiveDateTime ||
        statement.effectivePeriod?.start

      return withDetails({
        title: getSimpleResourceDisplay(statement),
        dateLabel: rawDateValue ? 'Recorded' : undefined,
        dateValue: rawDateValue ? formatDate(rawDateValue) : undefined,
      }, statement, resolve)
    })
}

function getKnownAllergies(bundle: Bundle | null, resolve?: ResolveResourceReference): ClinicalListItem[] {
  return getBundleResources<AllergyIntolerance>(bundle, 'AllergyIntolerance')
    .filter((allergy) => allergy.verificationStatus?.coding?.[0]?.code !== 'entered-in-error')
    .sort((a, b) =>
      compareClinicalDatesDesc(
        a.lastOccurrence || a.recordedDate,
        b.lastOccurrence || b.recordedDate,
        a.meta?.lastUpdated,
        b.meta?.lastUpdated,
      ),
    )
    .map((allergy) => {
      const hasLastOccurrence = Boolean(allergy.lastOccurrence)
      const rawDateValue = allergy.lastOccurrence || allergy.recordedDate

      return withDetails({
        title: getSimpleResourceDisplay(allergy),
        dateLabel: rawDateValue
          ? hasLastOccurrence
            ? 'Last occurrence'
            : 'Recorded'
          : undefined,
        dateValue: rawDateValue ? formatDate(rawDateValue) : undefined,
        secondaryText:
          allergy.type === 'allergy'
            ? `${capitalize(allergy.category?.[0] || 'Allergy')} allergy`
            : allergy.type
              ? capitalize(allergy.type)
              : undefined,
      }, allergy, resolve)
    })
}

function getMostRecentVitals(bundle: Bundle | null, resolve?: ResolveResourceReference): ClinicalListItem[] {
  const observations = getBundleResources<Observation>(bundle, 'Observation').filter(
    (observation) => {
      const status = observation.status
      return !status || ['final', 'amended'].includes(status)
    },
  )

  // Select one latest usable Observation per supported vital, not simply the latest panel.
  const latestBloodPressure = getLatestBloodPressure(observations, resolve)
  const latestHeartRate = getLatestQuantityObservation(observations, HEART_RATE_CODES)
  const latestRespiratoryRate = getLatestQuantityObservation(
    observations,
    RESPIRATORY_RATE_CODES,
  )
  const latestTemperature = getLatestQuantityObservation(
    observations,
    BODY_TEMPERATURE_CODES,
  )
  const latestOxygenSaturation = getLatestQuantityObservation(
    observations,
    OXYGEN_SATURATION_CODES,
  )

  return [
    latestBloodPressure,
    latestHeartRate
      ? quantityObservationToItem('Heart rate', latestHeartRate, resolve)
      : null,
    latestRespiratoryRate
      ? quantityObservationToItem('Respiratory rate', latestRespiratoryRate, resolve)
      : null,
    latestTemperature
      ? quantityObservationToItem('Body temperature', latestTemperature, resolve)
      : null,
    latestOxygenSaturation
      ? quantityObservationToItem('Oxygen saturation', latestOxygenSaturation, resolve)
      : null,
  ].filter((item): item is ClinicalListItem => Boolean(item))
    .sort((a, b) => sortByObservationDateDesc(a.resource as Observation, b.resource as Observation))
}

function getAdvanceDirectives(bundle: Bundle | null): SelectableClinicalListItem[] {
  return getBundleResources<DocumentReference>(bundle, 'DocumentReference')
    .filter((documentReference) =>
      Boolean(documentReference.id) &&
      documentReference.category?.some((category) =>
        hasCoding(category.coding, ADVANCE_DIRECTIVE_CATEGORY_CODES),
      ),
    )
    .sort((a, b) => compareClinicalDatesDesc(a.date, b.date, a.meta?.lastUpdated, b.meta?.lastUpdated))
    .map((documentReference) => ({
      id: documentReference.id!,
      resource: documentReference,
      title: getCodeableConceptText(documentReference.type) || placeholderValue(),
      dateLabel: documentReference.date ? 'Date' : undefined,
      dateValue: documentReference.date ? formatDate(documentReference.date) : undefined,
      secondaryText: truncateText(
        documentReference.description,
        ADVANCE_DIRECTIVE_DESCRIPTION_MAX_LENGTH,
      ),
    }))
}

function getLatestBloodPressure(
  observations: Observation[],
  resolve?: ResolveResourceReference,
): ClinicalListItem | null {
  const candidates = observations
    .filter((observation) => hasCoding(observation.code?.coding, BLOOD_PRESSURE_PANEL_CODES))
    .sort(sortByObservationDateDesc)

  for (const observation of candidates) {
    const systolic = observation.component?.find((component) =>
      hasCoding(component.code?.coding, SYSTOLIC_BP_CODES),
    )?.valueQuantity
    const diastolic = observation.component?.find((component) =>
      hasCoding(component.code?.coding, DIASTOLIC_BP_CODES),
    )?.valueQuantity

    if (systolic?.value != null && diastolic?.value != null) {
      return withDetails({
        title: 'Blood pressure',
        secondaryText: `${systolic.value}/${diastolic.value} ${systolic.unit || 'mmHg'}`,
        dateLabel: 'Observed',
        dateValue: formatDate(getObservationDate(observation)),
      }, observation, resolve)
    }
  }

  return null
}

function getLatestQuantityObservation(
  observations: Observation[],
  codes: Set<string>,
) {
  return observations
    .filter((observation) => hasCoding(observation.code?.coding, codes))
    .filter((observation) => observation.valueQuantity?.value != null)
    .sort(sortByObservationDateDesc)[0]
}

function quantityObservationToItem(
  title: string,
  observation: Observation,
  resolve?: ResolveResourceReference,
): ClinicalListItem {
  return withDetails({
    title,
    secondaryText: formatQuantity(observation.valueQuantity),
    dateLabel: 'Observed',
    dateValue: formatDate(getObservationDate(observation)),
  }, observation, resolve)
}

function formatQuantity(quantity: Quantity | undefined) {
  if (quantity?.value == null) return placeholderValue()
  return `${quantity.value} ${quantity.unit || ''}`.trim()
}

function truncateText(value: string | undefined, maxLength: number) {
  if (!value) return undefined

  const normalized = value.trim()
  if (normalized.length <= maxLength) return normalized

  return `${normalized.slice(0, Math.max(0, maxLength - 3)).trimEnd()}...`
}

function hasCoding(coding: Coding[] | undefined, codes: Set<string>) {
  return coding?.some((item) => Boolean(item.code && codes.has(item.code))) ?? false
}

function getObservationDate(observation: Observation) {
  return (
    observation.effectiveDateTime ||
    observation.issued ||
    observation.meta?.lastUpdated ||
    undefined
  )
}

function sortByObservationDateDesc(a: Observation, b: Observation) {
  return compareClinicalDatesDesc(getObservationDate(a), getObservationDate(b), a.meta?.lastUpdated, b.meta?.lastUpdated)
}

function capitalize(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1)
}
