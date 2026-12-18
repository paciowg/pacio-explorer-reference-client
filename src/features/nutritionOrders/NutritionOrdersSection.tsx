/** Presents typed nutrition order disclosures and the creation action within the patient summary. */
import type { ClinicalListItem } from '../../components/clinicalTypes'
import { ClinicalSummarySection } from '../../components/ClinicalSummarySection'
import { navigateTo } from '../../lib/routing/routes'

export function NutritionOrdersSection({ items, patientId, emptyMessage, baseUrl, incomplete }: { items: ClinicalListItem[]; patientId: string; emptyMessage: string; baseUrl?: string; incomplete?: boolean }) {
  return <ClinicalSummarySection
    category="nutrition-orders"
    title="Nutrition Orders"
    items={items}
    emptyMessage={emptyMessage}
    baseUrl={baseUrl}
    showResourceType
    incomplete={incomplete}
    footer={<button type="button" className="secondary-button outline compact" onClick={() => navigateTo(`/patients/${patientId}/nutrition-orders/new`)}>Create Nutrition Order</button>}
  />
}
