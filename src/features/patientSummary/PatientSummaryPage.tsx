/** Shares patient data across summary tabs and category routes, and completes truncated categories on demand. */
import { PanelServerDetails } from '../../components/PanelServerDetails'
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from 'react'
import type { Bundle, BundleEntry, Patient, Resource } from 'fhir/r4'
import { PatientRecordListContext, type PatientRecordRoute } from '../../components/patientRecordListContext'
import { ClinicalSummarySection } from '../../components/ClinicalSummarySection'
import { FhirJsonLink } from '../../components/FhirJsonLink'
import { DevicesSection } from '../devices/DevicesSection'
import { NutritionIntakesSection } from '../nutritionIntakes/NutritionIntakesSection'
import { NutritionOrdersSection } from '../nutritionOrders/NutritionOrdersSection'
import { PatientObservationsSection } from '../observations/PatientObservationsSection'
import { vitalSignsCategory } from '../observations/observationModel'
import { fetchPatient, fetchPatientEverything } from '../../lib/fhir/client'
import { getPatientObservationsPath, getRouteHref, navigateTo, type PatientRecordCategory, type PatientView } from '../../lib/routing/routes'
import { useSavedServers } from '../servers/useSavedServers'
import { buildPatientSummaryModel, type PatientSummaryModel } from './patientSummaryModel'
import { PatientDocumentsView } from './PatientDocumentsView'
import { QuestionnaireResponsesSection } from './QuestionnaireResponsesSection'
import { isSummaryCategory, loadPatientCategory } from './patientCategoryData'

type PatientSummaryPageProps = {
  patientId: string
  view: PatientView
  records?: PatientRecordRoute
  observationCategory?: string
}

function logBundleResourceSummary(patientId: string, entries: BundleEntry[] | undefined) {
  const resourceCounts = new Map<string, number>()

  for (const entry of entries ?? []) {
    const resourceType = entry.resource?.resourceType || 'Unknown'
    resourceCounts.set(resourceType, (resourceCounts.get(resourceType) ?? 0) + 1)
  }

  console.log(`Retrieving data for patient ${patientId}`)

  if (resourceCounts.size === 0) {
    console.log('0 resources returned')
    return
  }

  Array.from(resourceCounts.entries())
    .sort(([resourceTypeA], [resourceTypeB]) =>
      resourceTypeA.localeCompare(resourceTypeB),
    )
    .forEach(([resourceType, count]) => {
      console.log(`${count} ${resourceType} resource${count === 1 ? '' : 's'}`)
    })
}

function isPatient(resource: Resource | undefined, patientId: string): resource is Patient {
  return resource?.resourceType === 'Patient' && resource.id === patientId
}

export function PatientSummaryPage({ patientId, view, records, observationCategory }: PatientSummaryPageProps) {
  const { activeServer } = useSavedServers()
  const [source, setSource] = useState<{ patient: Patient; bundle: Bundle | null; summary: PatientSummaryModel } | null>(null)
  const [categoryResults, setCategoryResults] = useState<Partial<Record<PatientRecordCategory, PatientSummaryModel>>>({})
  const [categoryFailure, setCategoryFailure] = useState<{ route: PatientRecordRoute; message: string }>()
  const summaryScroll = useRef<{ top: number; link: string } | null>(null)
  const backLink = useRef<HTMLAnchorElement>(null)
  const baseUrl = activeServer?.baseUrl
  const category = records?.category
  const categoryResult = category ? categoryResults[category] : undefined
  const summary = categoryResult ?? source?.summary
  const incomplete = !categoryResult && (!source?.bundle || Boolean(source.bundle.link?.some((link) => link.relation === 'next')))
  const [isLoading, setIsLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [fallbackMessage, setFallbackMessage] = useState('')

  useEffect(() => {
    if (!activeServer) {
      navigateTo('/')
      return
    }

    const baseUrl = activeServer.baseUrl

    let isMounted = true
    setIsLoading(true)
    setErrorMessage('')
    setFallbackMessage('')

    async function load() {
      try {
        const bundle = await fetchPatientEverything(baseUrl, patientId, {
          maxResults: 500,
          pageCount: 250,
          preserveContinuation: true,
        })

        const patient =
          bundle.entry
            ?.map((entry) => entry.resource)
            .find((resource): resource is Patient => isPatient(resource, patientId)) ||
          (await fetchPatient(baseUrl, patientId))

        if (!isMounted) return

        logBundleResourceSummary(patientId, bundle.entry)

        setSource({ patient, bundle, summary: buildPatientSummaryModel({ patient, bundle, bundleAvailable: true, baseUrl }) })
      } catch (everythingError) {
        // Some R4 servers do not implement Patient/$everything; demographics still work from Patient.
        console.warn(
          `Failed to retrieve $everything data for patient ${patientId}. Falling back to Patient/${patientId}.`,
          everythingError,
        )

        try {
          const patient = await fetchPatient(baseUrl, patientId)
          if (!isMounted) return

          console.log(`Retrieving data for patient ${patientId}`)
          console.log('Fallback to Patient resource only')
          console.log('1 Patient resource')

          setSource({ patient, bundle: null, summary: buildPatientSummaryModel({ patient, bundle: null, bundleAvailable: false }) })
          setFallbackMessage(
            '$everything was unavailable for this patient. Showing patient-only fallback data.',
          )
        } catch (error) {
          if (!isMounted) return
          setErrorMessage(
            error instanceof Error
              ? error.message
              : 'Unable to load the patient summary.',
          )

          console.error(`Failed to load summary for patient ${patientId}.`, error)
        }
      } finally {
        if (isMounted) {
          setIsLoading(false)
        }
      }
    }

    void load()

    return () => {
      isMounted = false
    }
  }, [activeServer, patientId])

  useEffect(() => {
    if (!records || !isSummaryCategory(records.category) || !incomplete || !source || !baseUrl) return
    const controller = new AbortController()
    const category = records.category
    loadPatientCategory(baseUrl, patientId, category, source.bundle, controller.signal).then((bundle) => {
      if (controller.signal.aborted) return
      const result = buildPatientSummaryModel({ patient: source.patient, bundle, bundleAvailable: true, baseUrl })
      setCategoryResults((previous) => ({ ...previous, [category]: result }))
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) setCategoryFailure({ route: records, message: error instanceof Error ? error.message : 'Additional records are unavailable.' })
    })
    return () => controller.abort()
  }, [records, incomplete, source, baseUrl, patientId])

  useLayoutEffect(() => {
    if (!source || isLoading) return
    if (category) {
      backLink.current?.focus({ preventScroll: true })
      window.scrollTo({ top: 0, behavior: 'instant' })
    } else if (summaryScroll.current) {
      const { top, link } = summaryScroll.current
      summaryScroll.current = null
      Array.from(document.links).find((anchor) => anchor.getAttribute('href') === link)?.focus({ preventScroll: true })
      window.scrollTo({ top, behavior: 'instant' })
    }
  }, [category, source, isLoading])

  function openCategory(event: MouseEvent<HTMLAnchorElement>) {
    if (event.button === 0 && !event.metaKey && !event.ctrlKey && !event.altKey && !event.shiftKey) {
      summaryScroll.current = { top: window.scrollY, link: event.currentTarget.hash }
    }
  }

  if (!activeServer) {
    return null
  }

  const summaryCategoryIncomplete = Boolean(category && isSummaryCategory(category) && incomplete)
  const categoryError = categoryFailure?.route === records ? categoryFailure?.message : undefined

  return (
    <section className="panel">
      <div className="panel-header">
        <div>
          <h2>{records ? `Patient ${view === 'documents' ? 'documents' : 'clinical records'}` : 'Patient summary'}</h2>
        </div>

        <PanelServerDetails label={activeServer.label} baseUrl={activeServer.baseUrl} />
      </div>

      <div className="summary-preview-panel full-width-panel">
        {isLoading ? <div className="info-banner">Loading patient summary...</div> : null}
        {fallbackMessage && !records && view !== 'observations' ? <div className="warning-banner">{fallbackMessage}</div> : null}
        {errorMessage ? <div className="error-banner">{errorMessage}</div> : null}

        {!isLoading && !errorMessage && summary ? (
          <>
            <section className="patient-summary-hero">
              <div>
                <p className="patient-summary-name">{summary.patientName}</p>
                <p className="patient-summary-meta">{summary.patientMeta}</p>
                <FhirJsonLink resource={{ resourceType: 'Patient', id: patientId }} baseUrl={activeServer.baseUrl} />
              </div>
              {summary.bundleStatusText && !records && view !== 'observations' ? (
                <div className={`bundle-status ${summary.bundleStatusTone}`}>
                  {summary.bundleStatusText}
                </div>
              ) : null}
            </section>

            {records ? <div className="page-actions page-actions-spaced">
              <a ref={backLink} className="secondary-button outline" href={getRouteHref(`/patients/${encodeURIComponent(patientId)}?view=${view}`)} onClick={(event) => {
                if (summaryScroll.current && !event.metaKey && !event.ctrlKey && !event.altKey && !event.shiftKey) {
                  event.preventDefault()
                  window.history.back()
                }
              }}>Back to {view === 'documents' ? 'Documents' : 'Clinical Information'}</a>
            </div> : <nav className="patient-view-nav" aria-label="Patient information">
              <a href={getRouteHref(`/patients/${encodeURIComponent(patientId)}`)} aria-current={view === 'personal' ? 'page' : undefined}>Personal Information</a>
              <a href={getRouteHref(`/patients/${encodeURIComponent(patientId)}?view=clinical`)} aria-current={view === 'clinical' ? 'page' : undefined}>Clinical Information</a>
              <a href={getRouteHref(getPatientObservationsPath(patientId))} aria-current={view === 'observations' ? 'page' : undefined}>Observations</a>
              <a href={getRouteHref(`/patients/${encodeURIComponent(patientId)}?view=documents`)} aria-current={view === 'documents' ? 'page' : undefined}>Documents</a>
            </nav>}

            {view === 'observations' ? <PatientObservationsSection
              baseUrl={activeServer.baseUrl} patientId={patientId} category={observationCategory} context={source?.bundle ?? null} />
              : null}

            {/* Keep each view mounted so switching navigation preserves expanded entries. */}
            <div className="summary-grid" hidden={view !== 'personal'}>
              <section className="summary-card wide">
                <h3>Personal Information</h3>
                <dl className="detail-grid">
                  <div>
                    <dt>First name</dt>
                    <dd>{summary.personalInformation.firstName}</dd>
                  </div>
                  <div>
                    <dt>Last name</dt>
                    <dd>{summary.personalInformation.lastName}</dd>
                  </div>
                  <div>
                    <dt>Date of birth</dt>
                    <dd>{summary.personalInformation.birthDate}</dd>
                  </div>
                  <div>
                    <dt>Gender identity</dt>
                    <dd>{summary.personalInformation.gender}</dd>
                  </div>
                  <div>
                    <dt>Sex assigned at birth</dt>
                    <dd>{summary.personalInformation.birthSex}</dd>
                  </div>
                  <div>
                    <dt>Marital status</dt>
                    <dd>{summary.personalInformation.maritalStatus}</dd>
                  </div>
                  <div className="span-2">
                    <dt>Medical record number</dt>
                    <dd>{summary.personalInformation.mrn}</dd>
                  </div>
                </dl>
              </section>

              <section className="summary-card">
                <h3>Demographics</h3>
                <dl className="stacked-details">
                  <div>
                    <dt>Race</dt>
                    <dd>{summary.demographics.race}</dd>
                  </div>
                  <div>
                    <dt>Ethnicity</dt>
                    <dd>{summary.demographics.ethnicity}</dd>
                  </div>
                  <div>
                    <dt>Language</dt>
                    <dd>{summary.demographics.language}</dd>
                  </div>
                </dl>
              </section>

              <section className="summary-card">
                <h3>Contact Information</h3>
                <dl className="stacked-details">
                  <div>
                    <dt>Address</dt>
                    <dd>{summary.contactInformation.address}</dd>
                  </div>
                  <div>
                    <dt>Phone</dt>
                    <dd>{summary.contactInformation.phone}</dd>
                  </div>
                  <div>
                    <dt>Email</dt>
                    <dd>{summary.contactInformation.email}</dd>
                  </div>
                </dl>
              </section>

              <section className="summary-card wide">
                <h3>Emergency Contacts</h3>
                {summary.emergencyContacts.length > 0 ? (
                  <div className="contact-cards">
                    {summary.emergencyContacts.map((contact) => (
                      <article
                        key={`${contact.name}-${contact.relationship}-${contact.phone}`}
                        className="contact-card"
                      >
                        <h4>
                          {contact.name} <span>({contact.relationship})</span>
                        </h4>
                        <dl className="stacked-details">
                          <div>
                            <dt>Phone</dt>
                            <dd>{contact.phone}</dd>
                          </div>
                          <div>
                            <dt>Email</dt>
                            <dd>{contact.email}</dd>
                          </div>
                          <div>
                            <dt>Address</dt>
                            <dd>{contact.address}</dd>
                          </div>
                        </dl>
                      </article>
                    ))}
                  </div>
                ) : (
                  <p className="empty-state">None recorded</p>
                )}
              </section>
            </div>

            <PatientRecordListContext.Provider value={{
              patientId,
              records,
              openCategory,
              status: summaryCategoryIncomplete && !categoryError ? 'Loading more records…' : undefined,
              warning: summaryCategoryIncomplete && categoryError ? `More records could not be loaded: ${categoryError}` : undefined,
            }}>
              <div className={records ? 'summary-grid patient-record-page' : 'summary-grid'} hidden={view !== 'clinical'}>
                <ClinicalSummarySection
                  baseUrl={activeServer.baseUrl}
                  category="active-problems"
                  incomplete={incomplete}
                  title="Active Problems"
                  items={summary.activeProblems}
                  emptyMessage={summary.clinicalSectionEmptyMessage}
                />
                <ClinicalSummarySection
                  baseUrl={activeServer.baseUrl}
                  title="Most Recent Vitals"
                  items={summary.mostRecentVitals}
                  emptyMessage={summary.clinicalSectionEmptyMessage}
                  footer={<a href={getRouteHref(getPatientObservationsPath(patientId, vitalSignsCategory))}>View vital history</a>}
                />
                <ClinicalSummarySection
                  baseUrl={activeServer.baseUrl}
                  category="medications"
                  incomplete={incomplete}
                  title="Medications"
                  items={summary.currentMedications}
                  emptyMessage={summary.clinicalSectionEmptyMessage}
                  renderItemActions={(resource) => resource.resourceType === 'MedicationStatement' && resource.id
                    ? <button type="button" className="secondary-button outline compact" onClick={() => navigateTo(`/patients/${encodeURIComponent(patientId)}/medication-statements/${encodeURIComponent(resource.id!)}/edit`)}>Edit Medication Statement</button>
                    : null}
                  footer={<button type="button" className="secondary-button outline compact" onClick={() => navigateTo(`/patients/${encodeURIComponent(patientId)}/medication-statements/new`)}>Create Medication Statement</button>}
                />
                <ClinicalSummarySection
                  baseUrl={activeServer.baseUrl}
                  category="allergies"
                  incomplete={incomplete}
                  title="Known Allergies"
                  items={summary.knownAllergies}
                  emptyMessage={summary.clinicalSectionEmptyMessage}
                />
                <NutritionOrdersSection incomplete={incomplete} items={summary.nutritionOrders} patientId={patientId} emptyMessage={summary.clinicalSectionEmptyMessage} baseUrl={activeServer.baseUrl} />
                <NutritionIntakesSection baseUrl={activeServer.baseUrl} patientId={patientId} bundle={source?.bundle ?? null}
                  enabled={view === 'clinical' && (!records || records.category === 'nutrition-intakes')} fullList={records?.category === 'nutrition-intakes'} />
                <DevicesSection incomplete={incomplete} entries={summary.devices} baseUrl={activeServer.baseUrl} patientId={patientId} emptyMessage={summary.clinicalSectionEmptyMessage} />
                <QuestionnaireResponsesSection
                  baseUrl={activeServer.baseUrl}
                  bundle={source?.bundle ?? null}
                  enabled={view === 'clinical' && (!records || records.category === 'questionnaire-responses')}
                  incomplete={incomplete}
                  items={summary.questionnaireResponses}
                  emptyMessage={summary.clinicalSectionEmptyMessage}
                />
              </div>

              <div className={records ? 'summary-grid patient-record-page' : 'summary-grid'} hidden={view !== 'documents'}>
                <PatientDocumentsView incomplete={incomplete} summary={summary} baseUrl={activeServer.baseUrl} patientId={patientId} />
              </div>
            </PatientRecordListContext.Provider>
          </>
        ) : null}
      </div>
    </section>
  )
}
