/** Verifies Patient clinical lists reuse collapsed summaries while reserving disclosures for clinical resources. */
import { renderToStaticMarkup } from 'react-dom/server'
import type { Bundle, Questionnaire, QuestionnaireResponse } from 'fhir/r4'
import { describe, expect, it } from 'vitest'
import { getPatientQuestionnaireResponses } from '../features/patientSummary/clinicalSummary'
import { QuestionnaireResponsesSection } from '../features/patientSummary/QuestionnaireResponsesSection'
import { ClinicalSummarySection } from './ClinicalSummarySection'
import { PatientRecordListContext } from './patientRecordListContext'
import { SelectableClinicalSummarySection } from './SelectableClinicalSummarySection'

describe('clinical summary sections', () => {
  it('renders patient questionnaire answers and nested follow-ups inside a disclosure', () => {
    const response: QuestionnaireResponse = {
      resourceType: 'QuestionnaireResponse', id: 'qr-1', status: 'completed', subject: { reference: 'Patient/p' },
      questionnaire: 'Questionnaire/fall-risk', authored: '2026-06-03',
      item: [{ linkId: 'fall', text: 'Recent fall', answer: [{ valueBoolean: false, item: [
        { linkId: 'visits', text: 'Follow-up visits', answer: [{ valueInteger: 0 }] },
      ] }] }, { linkId: 'reading', text: 'Uploaded log', answer: [{ valueAttachment: { title: 'Activity log' } }] }],
    }
    const questionnaire: Questionnaire = { resourceType: 'Questionnaire', id: 'fall-risk', status: 'active', title: 'Falls Risk Assessment', code: [{ display: 'Fall risk' }] }
    const bundle: Bundle = { resourceType: 'Bundle', type: 'collection', entry: [{ resource: response }, { resource: questionnaire }] }
    const baseUrl = 'https://example.test/fhir'
    const items = getPatientQuestionnaireResponses(bundle, 'p', baseUrl)
    const html = renderToStaticMarkup(<QuestionnaireResponsesSection items={items} baseUrl={baseUrl} bundle={bundle} enabled incomplete={false} emptyMessage="None recorded" />)

    expect(html).toContain('<details class="clinical-entry-disclosure">')
    expect(html.slice(0, html.indexOf('</summary>'))).toContain('Falls Risk Assessment')
    const details = html.slice(html.indexOf('</summary>'), html.indexOf('</details>'))
    expect(details).toContain('Recent fall: false')
    expect(details).toContain('Follow-up visits: 0')
    expect(details).toContain('Uploaded log: Activity log')
    expect(details).toContain('View FHIR JSON')
  })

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
