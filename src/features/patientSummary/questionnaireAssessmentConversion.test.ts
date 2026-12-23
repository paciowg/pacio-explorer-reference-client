/** Verifies conversion payloads, duplicate detection, and atomic publication at the FHIR boundary. */
import type { Bundle, Observation, Questionnaire, QuestionnaireResponse } from 'fhir/r4'
import { afterEach, expect, it, vi } from 'vitest'
import { buildPfeAssessments, pfeCollectionProfile, pfeSingleObservationProfile } from '../../igs/pacioPfe/assessmentObservations'
import { submitFhirTransaction } from '../../lib/fhir/resourceTransport'
import { prepareQuestionnaireAssessmentConversion } from './questionnaireAssessmentConversion'

const base = 'https://example.test/fhir'
const loinc = (code: string) => ({ system: 'http://loinc.org', code })
const questionnaire: Questionnaire = {
  resourceType: 'Questionnaire', id: 'global', version: '1', status: 'active', title: 'Global Health',
  code: [loinc('85524-7')],
  item: [
    { linkId: 'health', type: 'boolean', code: [loinc('61577-3')], item: [
      { linkId: 'details', type: 'decimal', repeats: true, code: [loinc('61583-1')], extension: [
        { url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-unit', valueCoding: { system: 'http://unitsofmeasure.org', code: '{score}', display: 'score' } },
      ] },
    ] },
    { linkId: 'same-day', type: 'date', text: 'Date of previous assessment' },
  ],
}
const response = {
  resourceType: 'QuestionnaireResponse',
  id: 'response',
  status: 'completed',
  questionnaire: 'Questionnaire/global|1',
  authored: '2026-12-23',
  subject: { reference: 'Patient/p' },
  author: { reference: 'Patient/p' },
  item: [
    { linkId: 'health', answer: [{ valueBoolean: false, item: [
      { linkId: 'details', answer: [{ valueDecimal: 0 }, { valueDecimal: 2 }] },
    ] }] },
    { linkId: 'same-day', answer: [{ valueDate: '2026-12-21' }] },
  ],
} satisfies QuestionnaireResponse
const bundle: Bundle = { resourceType: 'Bundle', type: 'collection', entry: [{ resource: questionnaire }] }
const existing: Observation = {
  resourceType: 'Observation', status: 'final', code: { text: 'Existing assessment' },
  meta: { profile: [`${pfeCollectionProfile}|2.0.0`] },
  derivedFrom: [{ reference: `${base}/QuestionnaireResponse/response/_history/3` }],
}

afterEach(() => vi.unstubAllGlobals())

it('converts nested and repeated answers, retaining the Patient performer, zero, false, units, and dates', () => {
  const { collection, members } = buildPfeAssessments(response, questionnaire)
  expect(collection).toMatchObject({
    code: { coding: [loinc('85524-7')] },
    meta: { profile: [pfeCollectionProfile] },
    effectiveDateTime: '2026-12-23',
    performer: [{ reference: 'Patient/p' }],
    derivedFrom: [{ reference: 'QuestionnaireResponse/response' }],
  })
  expect(members).toHaveLength(4)
  expect(members[0]).toMatchObject({
    meta: { profile: [pfeSingleObservationProfile] },
    performer: [{ reference: 'Patient/p' }],
    code: { coding: [loinc('61577-3')] },
    valueBoolean: false,
  })
  expect(members[1].valueQuantity).toEqual({ value: 0, system: 'http://unitsofmeasure.org', code: '{score}', unit: 'score' })
  expect(members[2].valueQuantity?.value).toBe(2)
  expect(members[3]).toMatchObject({ code: { text: 'Date of previous assessment' }, valueDateTime: '2026-12-21' })
})

it('uses member categories for an unmapped collection without guessing a collection ICF domain', () => {
  const { collection, members } = buildPfeAssessments(response, { ...questionnaire, code: [loinc('unknown')] })
  expect(collection.category?.flatMap(({ coding }) => coding?.map(({ code }) => code))).toEqual(['survey', 'functional-status'])
  expect(members[1].category?.flatMap(({ coding }) => coding?.map(({ code }) => code))).toEqual(['survey', 'functional-status', 'b2'])
})

it('adds a separate EOM category to the nine disability status questions only', () => {
  const disabilityCodes = ['69856-3', '69857-1', '69858-9', '69859-7', '69860-5', '69861-3', '98068-0', '98078-9', '98079-7']
  const items = [...disabilityCodes, '61583-1'].map((code, index) => ({
    linkId: `question-${index}`, type: 'choice' as const, code: [loinc(code)],
  }))
  const { collection, members } = buildPfeAssessments({
    ...response,
    item: items.map(({ linkId }) => ({ linkId, answer: [{ valueCoding: loinc('LA32-8') }] })),
  }, { ...questionnaire, code: [loinc('69856-3')], item: items })
  const eomCategory = { coding: [{
    system: 'https://globalalliantinc.com/enhancing-oncology-model/CodeSystem/eom-observation-category',
    code: 'patient-reported-disability-status',
  }] }

  expect(members).toHaveLength(items.length)
  for (const [index, code] of disabilityCodes.entries()) {
    const member = members[index]
    expect(member.code.coding).toEqual([loinc(code)])
    expect(member.category).toContainEqual(eomCategory)
    expect(member.category?.flatMap(({ coding }) => coding?.map((entry) => entry.code))).toEqual([
      'survey', code === '69858-9' ? 'cognitive-status' : 'functional-status', 'patient-reported-disability-status',
    ])
  }
  expect(collection.category?.flatMap(({ coding }) => coding?.map(({ code }) => code))).toEqual(['survey', 'functional-status'])
  expect(members.at(-1)?.category?.flatMap(({ coding }) => coding?.map(({ code }) => code))).toEqual(['survey', 'functional-status', 'b2'])
})

it('reports unsupported answers and never uses a linkId as a mapping key', () => {
  expect(() => buildPfeAssessments({
    ...response, item: [{ linkId: 'health', answer: [{ valueReference: { reference: 'Patient/other' } }] }],
  }, questionnaire)).toThrow('Conversion is unavailable for the answer')
  expect(() => buildPfeAssessments({
    ...response, item: [{ linkId: '61577-3', answer: [{ valueBoolean: true }] }],
  }, { ...questionnaire, code: [], item: [{ linkId: '61577-3', type: 'boolean', text: 'Health' }] }))
    .toThrow('This questionnaire type has no PFE category mapping')
})

it.each([
  { url: 'https://example.org/fhir/Questionnaire/pacio-ds-standalone-acs6-eom' },
  { url: `${base}/Questionnaire/imported`, name: 'PACIODSOrgBMotownHomeHealthAgencyPCDQ8EOM' },
])('includes only mapped LOINC items for the Connectathon instrument $url', (identity) => {
  const definition: Questionnaire = {
    ...identity, resourceType: 'Questionnaire', status: 'active', title: 'Disability Status',
    item: [
      { linkId: 'age', type: 'integer', text: 'Age at collection' },
      { linkId: 'other', type: 'reference', code: [loinc('69854-8')] },
      { linkId: 'cognition', type: 'choice', code: [loinc('69858-9')] },
    ],
  }
  const age = { linkId: 'age', answer: [{ valueInteger: 30 }] }
  const unmapped = { linkId: 'other', answer: [{ valueReference: { reference: 'Patient/other' } }] }
  const cognition = { linkId: 'cognition', answer: [{ valueCoding: loinc('LA32-8') }] }
  const { collection, members } = buildPfeAssessments({ ...response, item: [age, unmapped, cognition] }, definition)

  expect(collection.category?.flatMap(({ coding }) => coding?.map(({ code }) => code))).toEqual(['survey', 'cognitive-status'])
  expect(members).toHaveLength(1)
  expect(members[0]).toMatchObject({ code: { coding: [loinc('69858-9')] }, valueCodeableConcept: { coding: [loinc('LA32-8')] } })
  expect(() => buildPfeAssessments({ ...response, item: [age, unmapped] }, definition))
    .toThrow('This response has no answers with a PFE category mapping')
  expect(() => buildPfeAssessments({ ...response, item: [age, { ...unmapped, linkId: 'cognition' }] }, definition))
    .toThrow('Conversion is unavailable for the answer')
})

it('recognizes bundled conversions and follows a truncated derived-from search to find older conversions', async () => {
  const fetch = vi.fn()
    .mockResolvedValueOnce(Response.json({
      resourceType: 'Bundle', type: 'searchset', link: [{ relation: 'next', url: `${base}/Observation?page=2` }],
    }))
    .mockResolvedValueOnce(Response.json({ resourceType: 'Bundle', type: 'searchset', entry: [{ resource: existing }] }))
  vi.stubGlobal('fetch', fetch)
  const bundled: Bundle = { ...bundle, entry: [...bundle.entry!, { resource: existing }] }
  expect(await prepareQuestionnaireAssessmentConversion(base, bundled, response)).toBeNull()
  expect(fetch).not.toHaveBeenCalled()

  expect(await prepareQuestionnaireAssessmentConversion(base, bundle, response)).toBeNull()
  expect(fetch).toHaveBeenCalledTimes(2)
  expect(new URL(fetch.mock.calls[0][0]).searchParams.get('derived-from')).toBe('QuestionnaireResponse/response')
  expect(fetch.mock.calls[0][1].headers.Prefer).toBe('handling=strict')
})

it('writes the prepared transaction without a second search and requires every response entry to succeed', async () => {
  const fetch = vi.fn().mockResolvedValueOnce(Response.json({
    resourceType: 'Bundle', type: 'searchset', entry: [{
      resource: { ...existing, derivedFrom: [{ reference: 'https://different.test/fhir/QuestionnaireResponse/response' }] },
    }],
  }))
  vi.stubGlobal('fetch', fetch)
  const transaction = await prepareQuestionnaireAssessmentConversion(base, bundle, response)
  expect(transaction?.type).toBe('transaction')
  const entries = transaction!.entry!
  const collection = entries.at(-1)?.resource as Observation
  expect(collection.hasMember).toEqual(entries.slice(0, -1).map(({ fullUrl }) => ({ reference: fullUrl })))
  expect(entries.every(({ request }) => request?.method === 'POST' && !!request.ifNoneExist)).toBe(true)
  expect(new Set(entries.map(({ request }) => request?.ifNoneExist)).size).toBe(entries.length)

  const accepted = entries.map(() => ({ response: { status: '201 Created' } }))
  fetch.mockResolvedValueOnce(Response.json({ resourceType: 'Bundle', type: 'transaction-response', entry: accepted }))
  await submitFhirTransaction(base, transaction!)
  expect(fetch).toHaveBeenCalledTimes(2)
  expect(fetch.mock.calls[1][0]).toBe(base)
  expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual(transaction)

  fetch.mockResolvedValueOnce(Response.json({
    resourceType: 'Bundle', type: 'transaction-response',
    entry: [...accepted.slice(1), { response: { status: '422 Unprocessable Entity', outcome: {
      resourceType: 'OperationOutcome', issue: [{ severity: 'error', code: 'invalid', diagnostics: 'Invalid performer.' }],
    } } }],
  }))
  await expect(submitFhirTransaction(base, transaction!)).rejects.toThrow('Invalid performer.')
})
