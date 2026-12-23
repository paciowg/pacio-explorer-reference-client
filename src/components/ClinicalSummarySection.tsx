/** Renders clinical summaries with consistent empty states and optional actions supplied by their owning patient section. */
import type { ReactNode } from 'react'
import type { Resource } from 'fhir/r4'
import type { ClinicalListItem } from './clinicalTypes'
import { PatientRecordList } from './PatientRecordList'
import type { PatientRecordCategory } from '../lib/routing/routes'
import { ClinicalEntrySummary } from './ClinicalEntrySummary'
import { ExpandableFhirResource } from './FhirResourceDetails'

type ClinicalSummarySectionProps = {
  title: string
  category?: PatientRecordCategory
  incomplete?: boolean
  items: ClinicalListItem[]
  emptyMessage?: string
  footer?: ReactNode
  baseUrl?: string
  showResourceType?: boolean
  renderItemActions?: (resource: Resource) => ReactNode
  renderItemFooter?: (resource: Resource) => ReactNode
  onItemExpand?: (resource: Resource) => void
}

export function ClinicalSummarySection({
  title,
  category,
  incomplete,
  items,
  emptyMessage = 'None recorded',
  footer,
  baseUrl,
  showResourceType = false,
  renderItemActions,
  renderItemFooter,
  onItemExpand,
}: ClinicalSummarySectionProps) {
  return (
    <PatientRecordList
      title={title}
      category={category}
      incomplete={incomplete}
      items={items}
      emptyMessage={emptyMessage}
      columns={(item) => [item.title, item.secondaryText, item.dateValue, item.resource && 'status' in item.resource ? String(item.resource.status) : undefined]}
      footer={footer ? <div className="clinical-section-footer">{footer}</div> : null}
      renderItem={({ resource, ...item }) => resource ? (
        <ExpandableFhirResource
          key={`${resource.resourceType}-${resource.id || item.title}`}
          title={item.title}
          secondaryText={item.secondaryText}
          dateLabel={item.dateLabel}
          dateValue={item.dateValue}
          resource={resource}
          details={item.details || null}
          baseUrl={baseUrl}
          showResourceType={showResourceType}
          actions={renderItemActions?.(resource)}
          footer={renderItemFooter?.(resource)}
          onExpand={onItemExpand ? () => onItemExpand(resource) : undefined}
        />
      ) : (
        <li key={`${title}-${item.title}-${item.dateValue ?? ''}-${item.secondaryText ?? ''}`} className="clinical-list-item">
          <ClinicalEntrySummary
            title={item.title}
            secondaryText={item.secondaryText}
            dateLabel={item.dateLabel}
            dateValue={item.dateValue}
          />
        </li>
      )}
    />
  )
}
