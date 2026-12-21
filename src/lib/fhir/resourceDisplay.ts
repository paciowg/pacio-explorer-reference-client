/** Derives concise human-readable labels from common FHIR resources with safe fallbacks. */
import type {
  AllergyIntolerance,
  CarePlan,
  Composition,
  Condition,
  Device,
  DeviceRequest,
  DeviceUseStatement,
  Organization,
  Patient,
  Practitioner,
  PractitionerRole,
  RelatedPerson,
  DiagnosticReport,
  DocumentReference,
  Encounter,
  Goal,
  Immunization,
  List,
  Medication,
  MedicationRequest,
  MedicationStatement,
  NutritionOrder,
  Observation,
  Procedure,
  QuestionnaireResponse,
  Resource,
  ServiceRequest,
} from 'fhir/r4'
import type { BundleIndex } from './bundleIndex'
import { getCodeableConceptText, getNarrativeText, getDisplayNameFromHumanName } from './formatters'

function referenceDisplay(display: string | undefined, reference: string | undefined) {
  return display?.trim() || reference?.trim() || ''
}

/** Returns a simple label suitable for resource-selection lists and compact summaries. */
export function getSimpleResourceDisplay(resource: Resource, resolve?: BundleIndex['resolve']) {
  let display = ''
  switch (resource.resourceType) {
    case 'AllergyIntolerance': display = getCodeableConceptText((resource as AllergyIntolerance).code); break
    case 'CarePlan': display = (resource as CarePlan).title || (resource as CarePlan).description || ''; break
    case 'Composition': display = (resource as Composition).title || getCodeableConceptText((resource as Composition).type); break
    case 'Condition': display = getCodeableConceptText((resource as Condition).code); break
    case 'Device': display = (resource as Device).deviceName?.find((name) => name.name?.trim())?.name || getCodeableConceptText((resource as Device).type); break
    case 'DeviceRequest': {
      const request = resource as DeviceRequest
      display = getCodeableConceptText(request.codeCodeableConcept) || referenceDisplay(request.codeReference?.display, request.codeReference?.reference)
      break
    }
    case 'DeviceUseStatement': display = referenceDisplay((resource as DeviceUseStatement).device.display, (resource as DeviceUseStatement).device.reference); break
    case 'DiagnosticReport': display = getCodeableConceptText((resource as DiagnosticReport).code); break
    case 'DocumentReference': display = (resource as DocumentReference).description || getCodeableConceptText((resource as DocumentReference).type); break
    case 'Encounter': {
      const encounter = resource as Encounter
      display = getCodeableConceptText(encounter.type?.[0]) || encounter.class?.display || encounter.class?.code || getCodeableConceptText(encounter.reasonCode?.[0])
      break
    }
    case 'Goal': display = (resource as Goal).description?.text || ''; break
    case 'Immunization': display = getCodeableConceptText((resource as Immunization).vaccineCode); break
    case 'List': display = (resource as List).title || getCodeableConceptText((resource as List).code); break
    case 'Medication': display = getCodeableConceptText((resource as Medication).code); break
    case 'MedicationRequest':
    case 'MedicationStatement': {
      const { medicationCodeableConcept, medicationReference } = resource as MedicationRequest | MedicationStatement
      display = getCodeableConceptText(medicationCodeableConcept) || medicationReference?.display?.trim() || ''
      if (!display) {
        const medication = resolve?.(medicationReference?.reference, resource)
        display = (medication?.resourceType === 'Medication' ? getCodeableConceptText((medication as Medication).code) : '')
          || medicationReference?.reference?.trim() || ''
      }
      break
    }
    case 'Observation': display = getCodeableConceptText((resource as Observation).code); break
    case 'NutritionOrder': {
      const order = resource as NutritionOrder
      display = [
        ...(order.oralDiet?.type ?? []).map(getCodeableConceptText),
        ...(order.supplement ?? []).map((item) => item.productName || getCodeableConceptText(item.type)),
        order.enteralFormula?.baseFormulaProductName || getCodeableConceptText(order.enteralFormula?.baseFormulaType),
      ].filter(Boolean).join(' · ')
      if (!display) display = [order.oralDiet ? 'Oral diet' : '', order.supplement?.length ? 'Supplements' : '', order.enteralFormula ? 'Enteral formula' : ''].filter(Boolean).join(' · ')
      break
    }
    case 'Organization': display = (resource as Organization).name || ''; break
    case 'Patient': display = getDisplayNameFromHumanName((resource as Patient).name?.[0]); break
    case 'Practitioner': display = getDisplayNameFromHumanName((resource as Practitioner).name?.[0]); break
    case 'RelatedPerson': display = getDisplayNameFromHumanName((resource as RelatedPerson).name?.[0]); break
    case 'PractitionerRole': {
      const role = resource as PractitionerRole
      display = [role.practitioner?.display || role.practitioner?.reference, getCodeableConceptText(role.code?.[0])].filter(Boolean).join(' · ')
      break
    }
    case 'Procedure': display = getCodeableConceptText((resource as Procedure).code); break
    case 'QuestionnaireResponse': {
      const response = resource as QuestionnaireResponse
      display = getNarrativeText(response.text) || response.questionnaire || ''
      break
    }
    case 'ServiceRequest': display = getCodeableConceptText((resource as ServiceRequest).code); break
  }
  return display.trim() || `${resource.resourceType}${resource.id ? `/${resource.id}` : ''}`
}
