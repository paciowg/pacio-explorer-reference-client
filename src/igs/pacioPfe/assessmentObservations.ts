/** Converts completed questionnaire answers to PFE Observations without accessing the server. */
import type { CodeableConcept, Coding, Observation, Questionnaire, QuestionnaireItem, QuestionnaireResponse, QuestionnaireResponseItem, QuestionnaireResponseItemAnswer } from 'fhir/r4'
import { calendarDateValue } from '../../lib/dateTime'
import { pfeAssessmentMappings, pfeDomainDisplays, pfeMappedItemsOnlyQuestionnaires, type PfeAssessmentCategory } from './assessmentMappings'

const profileRoot = 'http://hl7.org/fhir/us/pacio-pfe/StructureDefinition'
export const pfeSingleObservationProfile = `${profileRoot}/pfe-observation-single`
export const pfeCollectionProfile = `${profileRoot}/pfe-collection`

const surveySystem = 'http://terminology.hl7.org/CodeSystem/observation-category'
const usCoreSystem = 'http://hl7.org/fhir/us/core/CodeSystem/us-core-category'
const icfSystem = 'http://hl7.org/fhir/sid/icf'
const questionnaireUnit = 'http://hl7.org/fhir/StructureDefinition/questionnaire-unit'
const categoryDisplays = { 'functional-status': 'Functional Status', 'cognitive-status': 'Cognitive Status' }

export type PfeAssessments = { collection: Observation; members: Observation[] }

function mappingFor(coding: Coding[] = []) {
  for (const { system, code } of coding) {
    if ((system === 'http://loinc.org' || system === 'https://loinc.org') && code && pfeAssessmentMappings[code]) {
      return pfeAssessmentMappings[code]
    }
  }
}

function categories(
  codes: readonly PfeAssessmentCategory[],
  domains: readonly string[] = [],
  additionalCodings: readonly Coding[] = [],
): CodeableConcept[] {
  return [
    { coding: [{ system: surveySystem, code: 'survey' }] },
    ...codes.map((code) => ({ coding: [{ system: usCoreSystem, code, display: categoryDisplays[code] }] })),
    ...domains.map((code) => ({ coding: [{ system: icfSystem, code, ...(pfeDomainDisplays[code] ? { display: pfeDomainDisplays[code] } : {}) }] })),
    ...additionalCodings.map((coding) => ({ coding: [{ ...coding }] })),
  ]
}

function observationCode(coding: Coding[] | undefined, text: string | undefined): CodeableConcept | undefined {
  const codes = coding?.filter((entry) => entry.code)
  const label = text?.trim()
  if (!codes?.length && !label) return
  return { ...(codes?.length ? { coding: codes } : {}), ...(label ? { text: label } : {}) }
}

function assessmentDate(authored: string | undefined) {
  const day = authored?.match(/^(\d{4}-\d{2}-\d{2})(?:T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2}))?$/)?.[1]
  const partial = authored?.match(/^\d{4}(?:-(?:0[1-9]|1[0-2]))?$/)
  if (!authored || (!day && !partial) || !Number.isFinite(Date.parse(authored))) {
    throw new Error('This response needs a valid authored date.')
  }
  if (day) calendarDateValue(day, 'authored date')
  return authored
}

function indexItems(items: QuestionnaireItem[] | undefined, index: Map<string, QuestionnaireItem>) {
  for (const item of items ?? []) {
    index.set(item.linkId, item)
    indexItems(item.item, index)
  }
}

function* answers(items: QuestionnaireResponseItem[] = []): Generator<{ item: QuestionnaireResponseItem; answer: QuestionnaireResponseItemAnswer }> {
  for (const item of items) {
    for (const answer of item.answer ?? []) {
      if (Object.keys(answer).some((key) => key.startsWith('value') || key.startsWith('_value'))) {
        yield { item, answer }
      }
      yield* answers(answer.item)
    }
    yield* answers(item.item)
  }
}

function answerValue(answer: QuestionnaireResponseItemAnswer, definition: QuestionnaireItem) {
  if (answer.valueCoding?.code) return { valueCodeableConcept: { coding: [answer.valueCoding] } }
  if (answer.valueBoolean !== undefined) return { valueBoolean: answer.valueBoolean }
  if (answer.valueInteger !== undefined) return { valueInteger: answer.valueInteger }
  if (answer.valueString?.trim()) return { valueString: answer.valueString }
  if (answer.valueDateTime || answer.valueDate) return { valueDateTime: answer.valueDateTime ?? answer.valueDate }
  if (answer.valueTime) return { valueTime: answer.valueTime }
  if (answer.valueQuantity) return { valueQuantity: answer.valueQuantity }
  if (answer.valueDecimal !== undefined) {
    const unit = definition.extension?.find((extension) => extension.url === questionnaireUnit)?.valueCoding
    return { valueQuantity: {
      value: answer.valueDecimal,
      ...(unit?.display ? { unit: unit.display } : {}),
      ...(unit?.system === 'http://unitsofmeasure.org' && unit.code ? { system: unit.system, code: unit.code } : {}),
    } }
  }
  throw new Error(`Conversion is unavailable for the answer to “${definition.text || definition.linkId}”.`)
}

export function buildPfeAssessments(response: QuestionnaireResponse, questionnaire: Questionnaire): PfeAssessments {
  if (response.status !== 'completed' || !/^[A-Za-z0-9.-]{1,64}$/.test(response.id || '')) {
    throw new Error('Only saved, completed responses can be converted.')
  }
  if (!response.subject?.reference) throw new Error('This response needs a patient reference.')
  const effectiveDateTime = assessmentDate(response.authored)
  const author = response.author
  // PFE narrows US Core's performer types. Preserve a Patient author for connectathon interoperability.
  if (!author?.reference?.match(/^(?:https?:\/\/[^\s]+\/|\/)?(?:Practitioner|PractitionerRole|Organization|Patient)\/[A-Za-z0-9.-]{1,64}(?:\/_history\/[A-Za-z0-9.-]{1,64})?$/)) {
    throw new Error('Conversion needs a Patient, Practitioner, PractitionerRole, or Organization author.')
  }
  const common = {
    resourceType: 'Observation' as const,
    status: 'final' as const,
    subject: response.subject,
    effectiveDateTime,
    performer: [author],
    derivedFrom: [{ reference: `QuestionnaireResponse/${response.id}` }],
  }
  const definitions = new Map<string, QuestionnaireItem>()
  indexItems(questionnaire.item, definitions)
  const panelMapping = mappingFor(questionnaire.code)
  const mappedItemsOnly = pfeMappedItemsOnlyQuestionnaires.has(questionnaire.url ?? '') ||
    pfeMappedItemsOnlyQuestionnaires.has(questionnaire.name ?? '')
  const answeredItems = Array.from(answers(response.item))
  if (!answeredItems.length) throw new Error('This response has no answers to convert.')
  const members = answeredItems.flatMap(({ item, answer }) => {
    const definition = definitions.get(item.linkId)
    if (!definition) throw new Error(`The Questionnaire is missing the definition for “${item.text || item.linkId}”.`)
    const mapping = mappingFor(definition.code)
    if (mappedItemsOnly && !mapping) return []
    const code = observationCode(definition.code, definition.text || item.text)
    if (!code) throw new Error(`The Questionnaire is missing the code and text for “${item.linkId}”.`)
    return [{ code, mapping, value: answerValue(answer, definition) }]
  })
  if (!members.length) throw new Error('This response has no answers with a PFE category mapping.')

  const panelCategories = panelMapping?.categories.length ? panelMapping.categories
    : Array.from(new Set(members.flatMap(({ mapping }) => mapping?.categories ?? [])))
  if (!panelCategories.length) throw new Error('This questionnaire type has no PFE category mapping.')
  const panelCode = observationCode(questionnaire.code, questionnaire.title || questionnaire.name)
  if (!panelCode) throw new Error('The Questionnaire needs a code or title for the PFE Collection.')

  return {
    collection: {
      ...common,
      meta: { profile: [pfeCollectionProfile] },
      code: panelCode,
      category: categories(panelCategories, panelMapping?.domains),
    },
    members: members.map(({ code, mapping, value }) => ({
      ...common,
      meta: { profile: [pfeSingleObservationProfile] },
      code,
      category: categories(
        mapping?.categories.length ? mapping.categories : panelCategories,
        mapping?.domains,
        mapping?.additionalCategoryCodings,
      ),
      ...value,
    })),
  }
}
