/** Verifies patient-view navigation and parsing of clinical creation, document, SMP, and FHIR viewer routes. */
import { describe, expect, it } from 'vitest'
import { getPatientObservationsPath, parseHashRoute } from './routes'

describe('parseHashRoute', () => {
  it.each([['transitions-of-care', 'toc'], ['advance-directives', 'adi'], ['smp-collections', 'smp']])('parses %s send routes independently of detail and creation', (path, kind) => {
    expect(parseHashRoute(`#/patients/patient%201/${path}/document%201/send`)).toEqual({ name: 'documentSend', patientId: 'patient 1', resourceId: 'document 1', kind })
  })
  it('parses medication statement creation routes', () => {
    expect(parseHashRoute('#/patients/patient%201/medication-statements/new')).toEqual({ name: 'patientMedicationStatementCreate', patientId: 'patient 1' })
  })
  it('parses medication statement update routes independently of creation', () => {
    expect(parseHashRoute('#/patients/patient%201/medication-statements/statement%201/edit')).toEqual({ name: 'patientMedicationStatementEdit', patientId: 'patient 1', statementId: 'statement 1' })
  })
  it.each([
    ['medication-lists/new', { name: 'smpListCreate' }],
    ['medication-lists/list-1', { name: 'smpListDetail', resourceId: 'list-1' }],
    ['medication-lists/list%201/edit', { name: 'smpListEdit', resourceId: 'list 1' }],
    ['smp-collections/new?list=list-1', { name: 'smpCollectionCreate' }],
    ['smp-collections/index-1', { name: 'smpCollectionDetail', resourceId: 'index-1' }],
  ])('parses the SMP route %s', (path, expected) => {
    expect(parseHashRoute(`#/patients/patient%201/${path}`)).toEqual({ ...expected, patientId: 'patient 1' })
  })
  it('defaults existing patient links and unknown views to personal information', () => {
    for (const suffix of ['', '?view=personal', '?view=unknown']) {
      expect(parseHashRoute(`#/patients/patient%201${suffix}`)).toEqual({
        name: 'patientDetail', patientId: 'patient 1', view: 'personal',
      })
    }
  })
  it.each(['clinical', 'observations', 'documents'] as const)('opens the %s patient view directly', (view) => {
    expect(parseHashRoute(`#/patients/patient%201?view=${view}`)).toEqual({
      name: 'patientDetail', patientId: 'patient 1', view,
    })
  })
  it('round trips a patient Observation category including its coding system', () => {
    const token = 'http://terminology.hl7.org/CodeSystem/observation-category|vital-signs'
    expect(parseHashRoute(`#${getPatientObservationsPath('patient 1', token)}`)).toEqual({
      name: 'patientDetail', patientId: 'patient 1', view: 'observations', observationCategory: token,
    })
  })
  it('parses raw-resource routes without a server and ignores legacy server parameters', () => {
    const expected = { name: 'fhirViewer', resourceType: 'Patient', resourceId: 'p' }
    expect(parseHashRoute('#/fhir/Patient/p')).toEqual(expected)
    expect(parseHashRoute('#/fhir/Patient/p?server=https%3A%2F%2Fother.test')).toEqual(expected)
  })
  it('decodes resource identifiers and rejects malformed encoding', () => {
    expect(parseHashRoute('#/fhir/Patient/p%201')).toEqual({ name: 'fhirViewer', resourceType: 'Patient', resourceId: 'p 1' })
    expect(parseHashRoute('#/fhir/Patient/%XX')).toEqual({ name: 'home' })
  })
  it('parses nutrition-order creation routes', () => {
    expect(parseHashRoute('#/patients/patient%201/nutrition-orders/new')).toEqual({ name: 'patientNutritionOrderCreate', patientId: 'patient 1' })
  })
  it('opens nutrition intake creation and full-list routes', () => {
    expect(parseHashRoute('#/patients/patient%201/nutrition-intakes/new')).toEqual({ name: 'patientNutritionIntakeCreate', patientId: 'patient 1' })
    expect(parseHashRoute('#/patients/patient%201/records/nutrition-intakes')).toMatchObject({ name: 'patientRecords', category: 'nutrition-intakes', view: 'clinical' })
  })
  it('parses portable-medical-order creation routes', () => {
    expect(parseHashRoute('#/patients/patient%201/portable-medical-orders/new')).toEqual({ name: 'patientPmoCreate', patientId: 'patient 1' })
  })
  it('parses patient device-request creation routes', () => {
    expect(parseHashRoute('#/patients/patient%201/device-requests/new')).toEqual({ name: 'patientDeviceRequestCreate', patientId: 'patient 1' })
  })
  it('parses TOC creation and detail routes without treating new as a document id', () => {
    expect(parseHashRoute('#/patients/patient-1/transitions-of-care/new')).toEqual({ name: 'patientTocCreate', patientId: 'patient-1' })
    expect(parseHashRoute('#/patients/patient-1/transitions-of-care/toc-1')).toEqual({ name: 'tocDetail', patientId: 'patient-1', documentReferenceId: 'toc-1' })
  })
  it('opens the dedicated category with the incoming filter and correct patient tab', () => {
    expect(parseHashRoute('#/patients/patient%201/records/medications?filter=older+aspirin')).toEqual({
      name: 'patientRecords', patientId: 'patient 1', view: 'clinical', category: 'medications', filter: 'older aspirin',
    })
    expect(parseHashRoute('#/patients/p/records/smp-collections')).toMatchObject({ name: 'patientRecords', view: 'documents', filter: '' })
    expect(parseHashRoute('#/patients/p/records/unknown')).toEqual({ name: 'home' })
  })

})
