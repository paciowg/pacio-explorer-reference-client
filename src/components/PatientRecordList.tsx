/** Presents a filterable patient category in the summary or in its dedicated route, using the same row renderer. */
import { useContext, useId, useState, type ReactNode } from 'react'
import { getRouteHref, type PatientRecordCategory } from '../lib/routing/routes'
import { PatientRecordListContext, type PatientRecordRoute } from './patientRecordListContext'

const PREVIEW_LIMIT = 10

type RecordListProps<T> = {
  category?: PatientRecordCategory
  title: string
  items: readonly T[]
  columns: (item: T) => readonly (string | undefined)[]
  renderItem: (item: T) => ReactNode
  emptyMessage?: string
  controls?: ReactNode
  footer?: ReactNode
  incomplete?: boolean
  status?: string
  warning?: string
}

export function PatientRecordList<T>(props: RecordListProps<T>) {
  const route = useContext(PatientRecordListContext)
  const id = useId()
  const [previewFilter, setPreviewFilter] = useState('')
  const [categoryFilter, setCategoryFilter] = useState<{ records: PatientRecordRoute; value: string }>()
  const records = route?.records?.category === props.category ? route?.records : undefined
  const filter = records ? (categoryFilter?.records === records ? categoryFilter.value : records.filter) : previewFilter
  const setFilter = records ? (value: string) => setCategoryFilter({ records, value }) : setPreviewFilter

  const { category, title, items, columns, renderItem, emptyMessage = 'None recorded', footer, incomplete } = props
  if (route?.records && !records) return null
  const status = props.status || (records ? route?.status : undefined)
  const warning = props.warning || (records ? route?.warning : undefined)

  const query = filter.trim().toLowerCase()
  const terms = query ? query.split(/\s+/) : []
  const matches = terms.length ? items.filter((item) => {
    const text = columns(item).filter(Boolean).join(' ').toLowerCase()
    return terms.every((term) => text.includes(term))
  }) : items
  const shown = category && !records ? matches.slice(0, PREVIEW_LIMIT) : matches
  const total = items.length
  const count = query
    ? `${shown.length < matches.length ? `Showing ${shown.length} of ` : ''}${matches.length} ${matches.length === 1 ? 'match' : 'matches'} · ${total} ${incomplete ? 'loaded' : 'total'}`
    : `${shown.length < total ? `Showing ${shown.length} of ` : ''}${total} ${incomplete ? 'loaded' : total === 1 ? 'entry' : 'entries'}`
  const categoryHref = route && category && !records && (total > PREVIEW_LIMIT || incomplete)
    ? getRouteHref(`/patients/${encodeURIComponent(route.patientId)}/records/${category}${query ? `?${new URLSearchParams({ filter })}` : ''}`)
    : undefined

  const noResults = query ? (incomplete ? 'No matches in loaded entries' : 'No matching entries') : incomplete ? 'No entries loaded' : emptyMessage

  return <section className="summary-card clinical-summary-card">
    <div className="clinical-summary-header">
      <h3>{title}</h3>
      {!status || total > 0 ? <span className="clinical-summary-cap" role="status">{count}{incomplete ? ' · More may be available' : ''}</span> : null}
    </div>
    {props.controls}
    {category ? <div className="patient-record-filter">
      <label className="visually-hidden" htmlFor={id}>Filter {title}</label>
      <input id={id} type="search" value={filter} placeholder={`Filter ${title.toLowerCase()}`} onChange={(event) => setFilter(event.currentTarget.value)} />
      {filter ? <button type="button" className="secondary-button outline compact" onClick={() => { setFilter(''); document.getElementById(id)?.focus() }}>Clear</button> : null}
    </div> : null}
    {warning ? <p className="warning-banner">{warning}</p> : null}
    {status ? <p role="status">{status}</p> : null}
    {shown.length ? <ul className="clinical-list">{shown.map(renderItem)}</ul>
      : !status && !warning ? <p className="empty-state">{noResults}</p> : null}
    {categoryHref ? <div className="clinical-section-footer"><a href={categoryHref} onClick={route?.openCategory}>{incomplete ? 'View full list' : `View all ${total}`}<span className="visually-hidden"> in {title}</span></a></div> : null}
    {footer}
  </section>
}
