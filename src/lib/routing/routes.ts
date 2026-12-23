/** Defines, parses, and generates the application's dependency-free hash routes. */
export type PatientView = 'personal' | 'clinical' | 'observations' | 'documents'

export const patientRecordCategories = {
  'active-problems': 'clinical',
  medications: 'clinical',
  allergies: 'clinical',
  devices: 'clinical',
  'nutrition-orders': 'clinical',
  'nutrition-intakes': 'clinical',
  'questionnaire-responses': 'clinical',
  'transitions-of-care': 'documents',
  'advance-directives': 'documents',
  'medication-lists': 'documents',
  'smp-collections': 'documents',
} as const

export type PatientRecordCategory = keyof typeof patientRecordCategories

export type AppRoute =
  | { name: 'home' }
  | { name: 'fhirViewer'; resourceType: string; resourceId: string }
  | { name: 'patients' }
  | { name: 'patientDetail'; patientId: string; view: PatientView; observationCategory?: string }
  | { name: 'patientRecords'; patientId: string; view: 'clinical' | 'documents'; category: PatientRecordCategory; filter: string }
  | { name: 'patientPmoCreate'; patientId: string }
  | { name: 'advanceDirectiveDetail'; patientId: string; documentReferenceId: string }
  | { name: 'patientTocCreate'; patientId: string }
  | { name: 'patientDeviceRequestCreate'; patientId: string }
  | { name: 'patientNutritionOrderCreate'; patientId: string }
  | { name: 'patientNutritionIntakeCreate'; patientId: string }
  | { name: 'patientMedicationStatementCreate'; patientId: string }
  | { name: 'patientMedicationStatementEdit'; patientId: string; statementId: string }
  | { name: 'tocDetail'; patientId: string; documentReferenceId: string }
  | { name: 'smpListCreate'; patientId: string }
  | { name: 'smpListDetail'; patientId: string; resourceId: string }
  | { name: 'smpListEdit'; patientId: string; resourceId: string }
  | { name: 'smpCollectionCreate'; patientId: string }
  | { name: 'smpCollectionDetail'; patientId: string; resourceId: string }
  | { name: 'documentSend'; patientId: string; resourceId: string; kind: 'toc' | 'adi' | 'smp' }

export function parseHashRoute(hash: string): AppRoute {
  const raw = hash.replace(/^#/, '') || '/'
  const [pathname, query = ''] = raw.split('?')
  const normalizedPath = pathname.startsWith('/') ? pathname : `/${pathname}`
  const segments = normalizedPath.split('/').filter(Boolean)

  const category = segments[3] as PatientRecordCategory
  if (segments.length === 4 && segments[0] === 'patients' && segments[2] === 'records' && Object.hasOwn(patientRecordCategories, category)) {
    return { name: 'patientRecords', patientId: decodeURIComponent(segments[1]), view: patientRecordCategories[category], category, filter: new URLSearchParams(query).get('filter') ?? '' }
  }

  if (segments.length === 5 && segments[0] === 'patients' && segments[4] === 'send') {
    const kind = segments[2] === 'transitions-of-care' ? 'toc' : segments[2] === 'advance-directives' ? 'adi' : segments[2] === 'smp-collections' ? 'smp' : null
    if (kind) return { name: 'documentSend', patientId: decodeURIComponent(segments[1]), resourceId: decodeURIComponent(segments[3]), kind }
  }

  if (segments.length === 5 && segments[0] === 'patients' && segments[2] === 'medication-lists' && segments[4] === 'edit') {
    return { name: 'smpListEdit', patientId: decodeURIComponent(segments[1]), resourceId: decodeURIComponent(segments[3]) }
  }

  if (segments.length === 4 && segments[0] === 'patients' && ['medication-lists', 'smp-collections'].includes(segments[2])) {
    const patientId = decodeURIComponent(segments[1])
    const list = segments[2] === 'medication-lists'
    if (segments[3] === 'new') return { name: list ? 'smpListCreate' : 'smpCollectionCreate', patientId }
    return { name: list ? 'smpListDetail' : 'smpCollectionDetail', patientId, resourceId: decodeURIComponent(segments[3]) }
  }

  if (segments.length === 3 && segments[0] === 'fhir') {
    try {
      return { name: 'fhirViewer', resourceType: decodeURIComponent(segments[1]), resourceId: decodeURIComponent(segments[2]) }
    } catch { return { name: 'home' } }
  }

  if (segments.length === 0) {
    return { name: 'home' }
  }
  if (segments.length === 4 && segments[0] === 'patients' && segments[2] === 'device-requests' && segments[3] === 'new') {
    return { name: 'patientDeviceRequestCreate', patientId: decodeURIComponent(segments[1]) }
  }
  if (segments.length === 4 && segments[0] === 'patients' && segments[2] === 'nutrition-orders' && segments[3] === 'new') {
    return { name: 'patientNutritionOrderCreate', patientId: decodeURIComponent(segments[1]) }
  }
  if (segments.length === 4 && segments[0] === 'patients' && segments[2] === 'nutrition-intakes' && segments[3] === 'new') {
    return { name: 'patientNutritionIntakeCreate', patientId: decodeURIComponent(segments[1]) }
  }
  if (segments.length === 4 && segments[0] === 'patients' && segments[2] === 'medication-statements' && segments[3] === 'new') {
    return { name: 'patientMedicationStatementCreate', patientId: decodeURIComponent(segments[1]) }
  }
  if (segments.length === 5 && segments[0] === 'patients' && segments[2] === 'medication-statements' && segments[4] === 'edit') {
    return { name: 'patientMedicationStatementEdit', patientId: decodeURIComponent(segments[1]), statementId: decodeURIComponent(segments[3]) }
  }

  if (segments.length === 1 && segments[0] === 'patients') {
    return { name: 'patients' }
  }

  if (
    segments.length === 4 &&
    segments[0] === 'patients' &&
    segments[2] === 'transitions-of-care' &&
    segments[3] === 'new'
  ) {
    return { name: 'patientTocCreate', patientId: decodeURIComponent(segments[1]) }
  }

  if (
    segments.length === 4 &&
    segments[0] === 'patients' &&
    segments[2] === 'transitions-of-care'
  ) {
    return {
      name: 'tocDetail',
      patientId: decodeURIComponent(segments[1]),
      documentReferenceId: decodeURIComponent(segments[3]),
    }
  }

  if (
    segments.length === 4 &&
    segments[0] === 'patients' &&
    segments[2] === 'advance-directives'
  ) {
    return {
      name: 'advanceDirectiveDetail',
      patientId: decodeURIComponent(segments[1]),
      documentReferenceId: decodeURIComponent(segments[3]),
    }
  }

  if (
    segments.length === 4 &&
    segments[0] === 'patients' &&
    segments[2] === 'portable-medical-orders' &&
    segments[3] === 'new'
  ) {
    return { name: 'patientPmoCreate', patientId: decodeURIComponent(segments[1]) }
  }

  if (segments.length === 2 && segments[0] === 'patients') {
    const parameters = new URLSearchParams(query)
    const requestedView = parameters.get('view')
    const view = requestedView === 'clinical' || requestedView === 'observations' || requestedView === 'documents' ? requestedView : 'personal'
    const observationCategory = view === 'observations' ? parameters.get('category') : null
    return { name: 'patientDetail', patientId: decodeURIComponent(segments[1]), view, ...(observationCategory ? { observationCategory } : {}) }
  }

  return { name: 'home' }
}

export function getPatientObservationsPath(patientId: string, category?: string) {
  const query = new URLSearchParams({ view: 'observations', ...(category ? { category } : {}) })
  return `/patients/${encodeURIComponent(patientId)}?${query}`
}

export function getRouteHref(path: string) {
  return `#${path}`
}

export function navigateTo(path: string) {
  window.location.hash = path
}
