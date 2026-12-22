/** Completes one patient category when a summary loaded only part of the patient's record. */
import type { AllergyIntolerance, Bundle, Condition, Device, DeviceRequest, DeviceUseStatement, DocumentReference, MedicationStatement, NutritionOrder, QuestionnaireResponse, Reference, Resource } from 'fhir/r4'
import { samePatient } from '../../lib/fhir/destinationPatient'
import { searchResources } from '../../lib/fhir/resourceTransport'
import type { PatientRecordCategory } from '../../lib/routing/routes'

type ClinicalCategory = Exclude<PatientRecordCategory, 'medication-lists' | 'smp-collections' | 'nutrition-intakes'>
type PatientResource = Condition | MedicationStatement | AllergyIntolerance | DeviceRequest | DeviceUseStatement | Device | NutritionOrder | QuestionnaireResponse | DocumentReference

const categoryTypes = {
  'active-problems': ['Condition'],
  medications: ['MedicationStatement'],
  allergies: ['AllergyIntolerance'],
  devices: ['DeviceRequest', 'DeviceUseStatement', 'Device'],
  'nutrition-orders': ['NutritionOrder'],
  'questionnaire-responses': ['QuestionnaireResponse'],
  'transitions-of-care': ['DocumentReference'],
  'advance-directives': ['DocumentReference'],
} as const satisfies Record<ClinicalCategory, readonly PatientResource['resourceType'][]>

export function isSummaryCategory(category: PatientRecordCategory): category is ClinicalCategory {
  return Object.hasOwn(categoryTypes, category)
}

function patientReference(resource: PatientResource): Reference | undefined {
  if ('subject' in resource) return resource.subject
  if ('patient' in resource) return resource.patient
}

export async function loadPatientCategory(baseUrl: string, patientId: string, category: ClinicalCategory, summary: Bundle | null, signal: AbortSignal): Promise<Bundle> {
  const types: readonly PatientResource['resourceType'][] = categoryTypes[category]
  const searches = await Promise.all(types.map(async (type) => ({
    type,
    bundle: await searchResources(baseUrl, type, { patient: patientId }, { maxResults: Infinity, signal }),
  })))
  const matches = new Map<string, NonNullable<Bundle['entry']>[number]>()
  for (const { type, bundle } of searches) {
    for (const entry of bundle.entry ?? []) {
      const resource = entry.resource
      if (resource?.resourceType === type && resource.id && samePatient(baseUrl, patientId, patientReference(resource as PatientResource)?.reference)) {
        matches.set(`${type}/${resource.id}`, entry)
      }
    }
  }

  // Keep adjacent resources from the preview so the same detail and reference renderers can resolve them.
  const isCategoryType = (resource: Resource) => types.some((type) => type === resource.resourceType)
  const adjacent = (summary?.entry ?? []).filter(({ resource }) => resource && !isCategoryType(resource))
  if (category === 'devices') {
    for (const entry of summary?.entry ?? []) {
      if (entry.resource?.resourceType === 'Device' && !matches.has(`Device/${entry.resource.id}`) &&
          !samePatient(baseUrl, patientId, (entry.resource as Device).patient?.reference)) adjacent.push(entry)
    }
  }
  return { resourceType: 'Bundle', type: 'collection', entry: [...matches.values(), ...adjacent] }
}
