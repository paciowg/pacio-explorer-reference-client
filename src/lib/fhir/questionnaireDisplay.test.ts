/** Checks Questionnaire label selection and canonical resolution against the active FHIR server. */
import type { Bundle, Questionnaire } from 'fhir/r4'
import { afterEach, expect, it, vi } from 'vitest'
import { fetchQuestionnaireDisplay, getBundledQuestionnaireDisplay } from './questionnaireDisplay'

const baseUrl = 'https://example.test/fhir'
const canonical = 'https://forms.example/questionnaires/falls'
const questionnaire: Questionnaire = {
  resourceType: 'Questionnaire', id: 'falls', status: 'active', url: canonical, version: '1',
  code: [{ code: 'fallback' }, { display: 'Fall screening' }],
}

afterEach(() => vi.unstubAllGlobals())

it('uses a bundled definition for the referenced version and skips empty coding displays', () => {
  const other = { ...questionnaire, version: '2', title: 'New version' }
  const bundle: Bundle = { resourceType: 'Bundle', type: 'collection', entry: [{ resource: other }, { resource: questionnaire }] }
  expect(getBundledQuestionnaireDisplay(bundle, baseUrl, `${canonical}|1`)).toBe('Fall screening')
})

it('reads a local reference by id and prefers the Questionnaire title', async () => {
  const fetchMock = vi.fn().mockResolvedValue(Response.json({ ...questionnaire, title: 'Falls Risk Assessment' }))
  vi.stubGlobal('fetch', fetchMock)
  expect(await fetchQuestionnaireDisplay(baseUrl, 'Questionnaire/falls')).toBe('Falls Risk Assessment')
  expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([`${baseUrl}/Questionnaire/falls`])
})

it('looks up versioned canonicals on the active server and skips mismatched definitions', async () => {
  const other = { ...questionnaire, version: '2', title: 'New version' }
  const bundle: Bundle = { resourceType: 'Bundle', type: 'searchset', entry: [{ resource: other }, { resource: questionnaire }] }
  const fetchMock = vi.fn().mockResolvedValue(Response.json(bundle))
  vi.stubGlobal('fetch', fetchMock)
  expect(await fetchQuestionnaireDisplay(baseUrl, `${canonical}|1`)).toBe('Fall screening')
  expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
    `${baseUrl}/Questionnaire?${new URLSearchParams({ _count: '200', url: canonical, version: '1' })}`,
  ])
})
