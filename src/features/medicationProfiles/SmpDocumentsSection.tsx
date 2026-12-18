/** Loads patient-scoped SMP records and completes the selected category independently of the other document searches. */
import { useContext, useEffect, useState } from 'react'
import type { Bundle, DocumentReference, List } from 'fhir/r4'
import { ClinicalEntrySummary } from '../../components/ClinicalEntrySummary'
import { PatientRecordList } from '../../components/PatientRecordList'
import { PatientRecordListContext } from '../../components/patientRecordListContext'
import { compareClinicalDatesDesc } from '../../lib/dateTime'
import { formatDate, getCodeableConceptText } from '../../lib/fhir/formatters'
import { navigateTo } from '../../lib/routing/routes'
import { loadSmpDocuments, searchSmpIndexes, searchSmpLists } from './smpData'
import { SmpMedicationListItem } from './SmpMedicationListItem'

type SmpDocumentsData = {
  lists: List[] | null
  indexes: DocumentReference[] | null
  listError: string
  indexError: string
  listBundle?: Bundle
  indexBundle?: Bundle
}

function hasMore(bundle?: Bundle) {
  return Boolean(bundle?.link?.some((link) => link.relation === 'next'))
}

export function SmpDocumentsSection({ baseUrl, patientId }: { baseUrl: string; patientId: string }) {
  const route = useContext(PatientRecordListContext)?.records
  const [data, setData] = useState<SmpDocumentsData | null>(null)
  const [fullLists, setFullLists] = useState<List[]>()
  const [fullIndexes, setFullIndexes] = useState<DocumentReference[]>()
  const [failure, setFailure] = useState<{ route: typeof route; message: string }>()
  const listsSelected = route?.category === 'medication-lists'
  const indexesSelected = route?.category === 'smp-collections'
  const listLoading = Boolean(listsSelected && data && !fullLists && (!data.listBundle || hasMore(data.listBundle)))
  const indexLoading = Boolean(indexesSelected && data && !fullIndexes && (!data.indexBundle || hasMore(data.indexBundle)))

  useEffect(() => {
    const controller = new AbortController()
    void loadSmpDocuments(baseUrl, patientId, controller.signal).then((value) => {
      if (!controller.signal.aborted) setData(value)
    })
    return () => controller.abort()
  }, [baseUrl, patientId])

  useEffect(() => {
    if (!listLoading && !indexLoading) return
    const controller = new AbortController()
    const options = { maxResults: Infinity, signal: controller.signal }
    const search = listLoading
      ? searchSmpLists(baseUrl, patientId, { ...options, previous: data?.listBundle }).then(({ records }) => {
        if (!controller.signal.aborted) setFullLists(records)
      })
      : searchSmpIndexes(baseUrl, patientId, { ...options, previous: data?.indexBundle }).then(({ records }) => {
        if (!controller.signal.aborted) setFullIndexes(records)
      })
    void search.catch((error: unknown) => {
      if (!controller.signal.aborted) setFailure({ route, message: error instanceof Error ? error.message : 'Additional records are unavailable.' })
    })
    return () => controller.abort()
  }, [listLoading, indexLoading, data, baseUrl, patientId, route])

  const error = failure?.route === route ? failure?.message : undefined
  const visibleData = data && {
    ...data,
    ...(listsSelected && fullLists ? { lists: fullLists, listError: '', listBundle: undefined } : {}),
    ...(indexesSelected && fullIndexes ? { indexes: fullIndexes, indexError: '', indexBundle: undefined } : {}),
  }

  return <SmpDocumentsContent
    baseUrl={baseUrl}
    patientId={patientId}
    data={visibleData}
    listStatus={listLoading && !error ? 'Loading more records…' : undefined}
    indexStatus={indexLoading && !error ? 'Loading more records…' : undefined}
    listWarning={listLoading ? error : undefined}
    indexWarning={indexLoading ? error : undefined}
  />
}

export function SmpDocumentsContent({ baseUrl, patientId, data, listStatus, indexStatus, listWarning, indexWarning }: {
  baseUrl: string
  patientId: string
  data: SmpDocumentsData | null
  listStatus?: string
  indexStatus?: string
  listWarning?: string
  indexWarning?: string
}) {
  const byDate = (a: List | DocumentReference, b: List | DocumentReference) => compareClinicalDatesDesc(a.date, b.date, a.meta?.lastUpdated, b.meta?.lastUpdated)
  const patientPath = `/patients/${encodeURIComponent(patientId)}`
  return <>
    <PatientRecordList
      title="Standardized Medication Profile Medication Lists"
      category="medication-lists"
      items={[...(data?.lists ?? [])].sort(byDate)}
      incomplete={hasMore(data?.listBundle) || Boolean(data?.listError)}
      warning={listWarning ? `More records could not be loaded: ${listWarning}` : data?.listError && !listStatus ? `Lists unavailable: ${data.listError}` : undefined}
      status={listStatus ?? (!data ? 'Loading medication Lists…' : undefined)}
      columns={(list) => [list.title || getCodeableConceptText(list.code) || list.id || 'Medication List', list.status, list.date ? formatDate(list.date) : undefined]}
      renderItem={(list) => <SmpMedicationListItem key={`${baseUrl}:${patientId}:${list.id}`} list={list} baseUrl={baseUrl} patientId={patientId} />}
      footer={<div className="clinical-section-footer"><button type="button" className="secondary-button outline compact" onClick={() => navigateTo(`${patientPath}/medication-lists/new`)}>Create medication list</button></div>}
    />
    <PatientRecordList
      title="Standardized Medication Profile Collections"
      category="smp-collections"
      items={[...(data?.indexes ?? [])].sort(byDate)}
      incomplete={hasMore(data?.indexBundle) || Boolean(data?.indexError)}
      warning={indexWarning ? `More records could not be loaded: ${indexWarning}` : data?.indexError && !indexStatus ? `Collections unavailable: ${data.indexError}` : undefined}
      status={indexStatus ?? (!data ? 'Loading SMP collections…' : undefined)}
      columns={(index) => [index.description || 'SMP medication collection', index.status, index.date ? formatDate(index.date) : undefined]}
      renderItem={(index) => <li key={index.id} className="clinical-list-selectable-item">
        <button type="button" className="clinical-select-button" onClick={() => navigateTo(`${patientPath}/smp-collections/${encodeURIComponent(index.id!)}`)}>
          <ClinicalEntrySummary title={index.description || 'SMP medication collection'} secondaryText={index.status} dateLabel={index.date ? 'Date' : undefined} dateValue={index.date ? formatDate(index.date) : undefined} />
        </button>
      </li>}
      footer={<div className="clinical-section-footer"><button type="button" className="secondary-button outline compact" onClick={() => navigateTo(`${patientPath}/smp-collections/new`)}>Create SMP collection</button></div>}
    />
  </>
}
