/** Verifies Patient clinical lists reuse collapsed summaries while reserving disclosures for clinical resources. */
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ClinicalSummarySection } from './ClinicalSummarySection'
import { PatientRecordListContext } from './patientRecordListContext'
import { SelectableClinicalSummarySection } from './SelectableClinicalSummarySection'

describe('clinical summary sections', () => {
  it('renders an expandable Patient resource with its original date label and no type badge', () => {
    const html = renderToStaticMarkup(
      <ClinicalSummarySection title="Active Problems" items={[{
        title: 'Infected ulcer of skin', dateLabel: 'Recorded', dateValue: '2026-07-14',
        resource: { resourceType: 'Condition', id: 'condition-1' },
        details: { groups: [{ fields: [{ label: 'Body site', values: ['Right hip'] }] }] },
      }]} />,
    )
    expect(html).toContain('<details class="clinical-entry-disclosure">')
    expect(html).toContain('aria-hidden="true">›</span>')
    expect(html).toContain('Recorded')
    expect(html).not.toContain('fhir-resource-type-badge')
  })

  it('keeps document entries navigation-only while using the shared summary markup', () => {
    const html = renderToStaticMarkup(
      <SelectableClinicalSummarySection
        title="Transitions of Care"
        items={[{ id: 'toc-1', title: 'Transfer Summary', dateLabel: 'Date', dateValue: '2026-07-14' }]}
        onSelect={() => undefined}
      />,
    )
    expect(html).toContain('class="clinical-list-main"')
    expect(html).toContain('class="clinical-select-button"')
    expect(html).not.toContain('<details')
    expect(html).not.toContain('clinical-entry-chevron')
  })
  it('caps the preview after sorting, and carries a filter that can match older entries into the category page', () => {
    const items = [...Array.from({ length: 10 }, (_, index) => ({ title: `Recent medication ${index}` })), { title: 'Older aspirin' }]
    const section = <ClinicalSummarySection title="Medications" category="medications" items={items} />
    const preview = renderToStaticMarkup(<PatientRecordListContext.Provider value={{ patientId: 'p' }}>{section}</PatientRecordListContext.Provider>)
    expect(preview).toContain('Showing 10 of 11 entries')
    expect(preview).toContain('#/patients/p/records/medications')
    expect(preview).not.toContain('Older aspirin')

    const filtered = renderToStaticMarkup(<PatientRecordListContext.Provider value={{ patientId: 'p',
      records: { name: 'patientRecords', patientId: 'p', category: 'medications', view: 'clinical', filter: 'ASPIRIN older' },
    }}>{section}</PatientRecordListContext.Provider>)
    expect(filtered).toContain('1 match · 11 total')
    expect(filtered).toContain('Older aspirin')
    expect(filtered).not.toContain('Recent medication')
    expect(filtered).not.toContain('View all')
  })

  it('offers the full list when a partial response has no loaded entries', () => {
    const html = renderToStaticMarkup(<PatientRecordListContext.Provider value={{ patientId: 'p' }}>
      <ClinicalSummarySection title="Medications" category="medications" items={[]} incomplete />
    </PatientRecordListContext.Provider>)
    expect(html).toContain('0 loaded · More may be available')
    expect(html).toContain('#/patients/p/records/medications')
    expect(html).toContain('View full list')
  })

})
