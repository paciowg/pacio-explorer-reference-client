/** Loads the patient's Observation search pages and renders the filtered collection and result rows. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Bundle } from 'fhir/r4'
import { ExpandableFhirResource } from '../../components/FhirResourceDetails'
import { PatientRecordList } from '../../components/PatientRecordList'
import { createBundleIndex } from '../../lib/fhir/bundleIndex'
import { formatDate, getCodeableConceptText } from '../../lib/fhir/formatters'
import { buildResourceDetailModel, formatObservationValue, type ResolveResourceReference } from '../../lib/fhir/resourceDetails'
import { searchResources } from '../../lib/fhir/resourceTransport'
import { getPatientObservationsPath, navigateTo } from '../../lib/routing/routes'
import { buildObservationModel, filterObservationRows, observationCategoryLabel, type ObservationRow } from './observationModel'

const emptyBundle: Bundle = { resourceType: 'Bundle', type: 'searchset' }

function nextPage(bundle?: Bundle) {
  return bundle?.link?.find(({ relation }) => relation === 'next')?.url
}

function ObservationEntry({ row, baseUrl, resolve }: {
  row: ObservationRow
  baseUrl: string
  resolve: ResolveResourceReference
}) {
  const { resource, members, unavailableMembers, timestamp, contained } = row
  const { status } = resource
  const count = members.length + unavailableMembers
  const result = formatObservationValue(resource) || getCodeableConceptText(resource.dataAbsentReason) ||
    (count ? `${count} ${count === 1 ? 'member' : 'members'}` :
      resource.component?.length ? `${resource.component.length} components` : 'Result unavailable')
  const secondaryText = status && status !== 'final' ? `${status.replaceAll('-', ' ')} · ${result}` : result
  return <ExpandableFhirResource
    title={getCodeableConceptText(resource.code) || 'Observation'}
    secondaryText={secondaryText}
    dateLabel={timestamp.dateLabel}
    dateValue={timestamp.dateValue ? formatDate(timestamp.dateValue) : undefined}
    resource={resource}
    details={buildResourceDetailModel(resource, resolve)}
    showResourceType={false}
    baseUrl={contained ? undefined : baseUrl}
    content={members.length || unavailableMembers ? <div className="observation-members">
      {members.length ? <ul className="clinical-list" aria-label="Member observations">
        {members.map((member) => <ObservationEntry key={`${member.contained ? '#' : ''}${member.resource.id}`} row={member} baseUrl={baseUrl} resolve={resolve} />)}
      </ul> : null}
      {unavailableMembers ? <p className="empty-state">{unavailableMembers} linked {unavailableMembers === 1 ? 'member is' : 'members are'} unavailable.</p> : null}
    </div> : undefined}
  />
}

export function PatientObservationsSection({ baseUrl, patientId, category = '', context }: {
  baseUrl: string
  patientId: string
  category?: string
  context: Bundle | null
}) {
  const [bundle, setBundle] = useState<Bundle>()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const request = useRef<AbortController | null>(null)
  const loadPage = useCallback(async (previous?: Bundle) => {
    if (request.current) return
    const controller = new AbortController()
    request.current = controller
    setLoading(true)
    setError('')
    try {
      const page = await searchResources(baseUrl, 'Observation', { patient: patientId, _sort: '-date', _count: '100' }, {
        previous, maxResults: previous ? (previous.entry?.length ?? 0) + 1 : 0, signal: controller.signal,
      })
      if (previous && nextPage(previous) === nextPage(page)) throw new Error('The server repeated an observation page.')
      if (!controller.signal.aborted) setBundle(page)
    } catch (error) {
      if (!controller.signal.aborted) setError(error instanceof Error ? error.message : 'Unable to load observations.')
    } finally {
      if (request.current === controller) request.current = null
      if (!controller.signal.aborted) setLoading(false)
    }
  }, [baseUrl, patientId])

  useEffect(() => {
    void loadPage()
    return () => {
      request.current?.abort()
      request.current = null
    }
  }, [loadPage])

  const model = useMemo(() => buildObservationModel(bundle ?? emptyBundle, baseUrl, patientId), [bundle, baseUrl, patientId])
  const rows = useMemo(() => filterObservationRows(model, category), [model, category])
  const resolve = useMemo(() => createBundleIndex({
    resourceType: 'Bundle', type: 'collection', entry: [...(context?.entry ?? []), ...(bundle?.entry ?? [])],
  }, baseUrl).resolve, [baseUrl, bundle, context])
  const options = Array.from(model.categories, ([value, label]) => ({ value, label }))
  if (category && !model.categories.has(category)) options.push({ value: category, label: observationCategoryLabel(category) })
  options.sort((a, b) => a.label.localeCompare(b.label) || a.value.localeCompare(b.value))
  const hasMore = Boolean(nextPage(bundle))
  const status = loading ? (bundle ? 'Loading more observations…' : 'Loading observations…')
    : category && !rows.length && hasMore ? 'No matches in loaded observations.' : undefined

  return <PatientRecordList
    title="Observations"
    items={rows}
    columns={() => []}
    renderItem={(row) => <ObservationEntry key={row.resource.id} row={row} baseUrl={baseUrl} resolve={resolve} />}
    incomplete={hasMore || Boolean(error)}
    status={status}
    warning={error}
    emptyMessage={category ? 'No observations match this category.' : 'No observations recorded.'}
    controls={<label className="field-group observation-category">
      <span>Category</span>
      <select value={category} onChange={(event) => navigateTo(getPatientObservationsPath(patientId, event.currentTarget.value))}>
        <option value="">All categories</option>
        {options.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
      </select>
    </label>}
    footer={hasMore || error ? <div className="clinical-section-footer">
      <button type="button" className="secondary-button outline compact" disabled={loading} onClick={() => void loadPage(bundle)}>
        {error ? 'Retry' : 'Load more observations'}
      </button>
    </div> : null}
  />
}
