/** Verifies patient scoping, collection grouping, and category filtering over loaded Observations. */
import type { Bundle, Observation } from 'fhir/r4'
import { expect, it } from 'vitest'
import { buildObservationModel, filterObservationRows, vitalSignsCategory } from './observationModel'

const base = 'https://example.test/fhir'
const eomSystem = 'https://globalalliantinc.com/enhancing-oncology-model/CodeSystem/eom-observation-category'
const eomCode = 'patient-reported-disability-status'
const eomCategory = `${eomSystem}|${eomCode}`
const eom = { coding: [{ system: eomSystem, code: eomCode }] }
const observation = (id: string, fields: Partial<Observation> = {}): Observation => ({
  resourceType: 'Observation', id, subject: { reference: 'Patient/p' }, status: 'final', code: { text: id }, ...fields,
})
const bundle = (...resources: Observation[]): Bundle => ({
  resourceType: 'Bundle', type: 'searchset', entry: resources.map((resource) => ({ resource })),
})

it('groups nested members and retains context for exact system-and-code category matches', () => {
  const root = observation('collection', { hasMember: [{ reference: '/Observation/panel' }, { reference: 'Observation/missing' }] })
  const panel = observation('panel', {
    hasMember: [
      { reference: `${base}/Observation/question/_history/1` },
      { reference: 'Observation/other-patient' },
      { reference: 'https://elsewhere.test/fhir/Observation/elsewhere' },
      { reference: '#contained' },
    ],
    contained: [observation('contained', { subject: undefined })],
  })
  const question = observation('question', { category: [eom], meta: { versionId: '1' } })
  const unrelated = observation('standalone', { category: [{ coding: [{ system: 'https://example.test/categories', code: eomCode }] }] })
  const sameIdElsewhere = observation('elsewhere')
  const otherPatient = observation('other-patient', { subject: { reference: 'Patient/other' }, category: [eom] })
  const model = buildObservationModel(bundle(root, question, panel, unrelated, sameIdElsewhere, otherPatient), base, 'p')

  expect(model.categories.get(eomCategory)).toBe('Patient-reported disability status')
  expect(filterObservationRows(model, '').map(({ resource }) => resource.id)).toEqual(['collection', 'standalone', 'elsewhere'])
  const [group] = filterObservationRows(model, eomCategory)
  expect(filterObservationRows(model, eomCategory)).toHaveLength(1)
  expect(group.resource.id).toBe('collection')
  expect(group.unavailableMembers).toBe(1)
  expect(group.members[0].resource.id).toBe('panel')
  expect(group.members[0].members.map(({ resource }) => resource.id)).toEqual(['question'])
  expect(group.members[0].unavailableMembers).toBe(2)
  expect(filterObservationRows(model, '')[0].members[0].members[1].contained).toBe(true)
})

it('orders dated observations by clinical date and update time, with absent dates last', () => {
  const model = buildObservationModel(bundle(
    observation('undated', { meta: { lastUpdated: '2026-02-15T12:00:00Z' } }),
    observation('earlier', { effectivePeriod: { start: '2026-02-12' } }),
    observation('old-update', { effectiveDateTime: '2026-02-13', meta: { lastUpdated: '2026-02-13T12:00:00Z' } }),
    observation('new-update', { effectiveDateTime: '2026-02-13', meta: { lastUpdated: '2026-02-14T12:00:00Z' } }),
    observation('latest', { effectiveInstant: '2026-02-14T12:00:00Z', category: [{
      coding: [{ system: 'http://terminology.hl7.org/CodeSystem/observation-category', code: 'vital-signs' }],
    }] }),
  ), base, 'p')
  expect(filterObservationRows(model, '').map(({ resource }) => resource.id)).toEqual([
    'latest', 'new-update', 'old-update', 'earlier', 'undated',
  ])
  expect(filterObservationRows(model, vitalSignsCategory).map(({ resource }) => resource.id)).toEqual(['latest'])
})

it('keeps standalone results visible until their collection loads and protects against reference cycles', () => {
  const panel = observation('panel', { hasMember: [{ reference: 'Observation/member' }] })
  const member = observation('member', { category: [eom], hasMember: [{ reference: 'Observation/panel' }] })
  const partial = buildObservationModel(bundle(member), base, 'p')
  expect(filterObservationRows(partial, eomCategory)[0].resource.id).toBe('member')
  const complete = buildObservationModel(bundle(panel, member), base, 'p')
  const [row] = filterObservationRows(complete, eomCategory)
  expect(row.resource.id).toBe('panel')
  expect(row.members[0].resource.id).toBe('member')
  expect(row.members[0].members).toEqual([])
})
