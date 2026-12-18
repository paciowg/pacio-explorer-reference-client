/** Renders clinical-summary items that can navigate to a resource-specific detail view. */
import type { ReactNode } from 'react'
import type { SelectableClinicalListItem } from './clinicalTypes'
import { PatientRecordList } from './PatientRecordList'
import type { PatientRecordCategory } from '../lib/routing/routes'
import { ClinicalEntrySummary } from './ClinicalEntrySummary'

type SelectableClinicalSummarySectionProps = {
  title: string
  category?: PatientRecordCategory
  incomplete?: boolean
  items: SelectableClinicalListItem[]
  emptyMessage?: string
  footer?: ReactNode
  onSelect: (item: SelectableClinicalListItem) => void
}

export function SelectableClinicalSummarySection({
  title,
  category,
  incomplete,
  items,
  emptyMessage = 'None recorded',
  footer,
  onSelect,
}: SelectableClinicalSummarySectionProps) {
  return (
    <PatientRecordList
      title={title}
      category={category}
      incomplete={incomplete}
      items={items}
      emptyMessage={emptyMessage}
      columns={(item) => [item.title, item.secondaryText, item.dateValue]}
      footer={footer}
      renderItem={(item) => (
        <li key={item.id} className="clinical-list-selectable-item">
          <button type="button" className="clinical-select-button" onClick={() => onSelect(item)}>
            <ClinicalEntrySummary
              title={item.title}
              secondaryText={item.secondaryText}
              dateLabel={item.dateLabel}
              dateValue={item.dateValue}
            />
          </button>
        </li>
      )}
    />
  )
}
