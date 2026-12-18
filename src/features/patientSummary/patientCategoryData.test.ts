/** Covers category searches across server pages and keeps other patients' resources out of the completed category. */
import type { Bundle, Condition, QuestionnaireResponse } from 'fhir/r4'
import { afterEach, expect, it, vi } from 'vitest'
import { loadPatientCategory } from './patientCategoryData'
import { buildClinicalSummary, getPatientQuestionnaireResponses } from './clinicalSummary'

afterEach(() => vi.unstubAllGlobals())

it('follows category pagination, deduplicates records, and preserves patient scoping and date order', async () => {
  const base = 'https://example.test/fhir'
  const condition = (id: string, subject: string, recordedDate: string): Condition => ({
    resourceType: 'Condition', id, subject: { reference: subject }, recordedDate, code: { text: id },
  })
  const recent = condition('Recent', 'Patient/p', '2026-05-02')
  const older = condition('Older', `${base}/Patient/p/_history/1`, '2026-04-01')
  const outside = condition('Outside', 'https://outside.test/fhir/Patient/p', '2026-05-03')
  const bundle = (resources: Condition[], next?: string): Bundle => ({
    resourceType: 'Bundle', type: 'searchset', entry: resources.map((resource) => ({ resource })),
    link: next ? [{ relation: 'next', url: next }] : undefined,
  })
  const next = `${base}/Condition?page=2`
  const fetchMock = vi.fn().mockResolvedValueOnce(Response.json(bundle([recent], next)))
    .mockResolvedValueOnce(Response.json(bundle([outside, older, recent])))
  vi.stubGlobal('fetch', fetchMock)

  const result = await loadPatientCategory(base, 'p', 'active-problems', null, new AbortController().signal)
  expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([`${base}/Condition?_count=200&patient=p`, next])
  expect(buildClinicalSummary(result).activeProblems.map((item) => item.title)).toEqual(['Recent', 'Older'])
})

it('loads patient QuestionnaireResponses and orders authored dates before undated entries', async () => {
  const baseUrl = 'https://example.test/fhir'
  const response = (id: string, fields?: Partial<QuestionnaireResponse>): QuestionnaireResponse => ({
    resourceType: 'QuestionnaireResponse', id, status: 'completed', subject: { reference: 'Patient/p' }, ...fields,
  })
  const bundle: Bundle = { resourceType: 'Bundle', type: 'searchset', entry: [
    response('undated'),
    response('earlier-update', { authored: '2026-06-03', meta: { lastUpdated: '2026-06-03T01:00:00Z' } }),
    response('later-update', { authored: '2026-06-03', meta: { lastUpdated: '2026-06-03T02:00:00Z' }, subject: { reference: `${baseUrl}/Patient/p/_history/1` } }),
    response('other-patient', { subject: { reference: 'Patient/other' } }),
    response('no-subject', { subject: undefined, source: { reference: 'Patient/p' } }),
  ].map((resource) => ({ resource })) }
  const fetchMock = vi.fn().mockResolvedValue(Response.json(bundle))
  vi.stubGlobal('fetch', fetchMock)

  const previewIds = getPatientQuestionnaireResponses(bundle, 'p', baseUrl).map((item) => item.resource?.id)
  expect(previewIds).toEqual(['later-update', 'earlier-update', 'undated'])
  const full = await loadPatientCategory(baseUrl, 'p', 'questionnaire-responses', null, new AbortController().signal)
  expect(fetchMock.mock.calls[0]?.[0]).toBe(`${baseUrl}/QuestionnaireResponse?_count=200&patient=p`)
  expect(getPatientQuestionnaireResponses(full, 'p', baseUrl).map((item) => item.resource?.id)).toEqual(previewIds)
})
