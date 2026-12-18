/** Enriches patient questionnaire headings with definition labels while the shared clinical list renders the responses. */
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Bundle, QuestionnaireResponse } from 'fhir/r4'
import { ClinicalSummarySection } from '../../components/ClinicalSummarySection'
import type { ClinicalListItem } from '../../components/clinicalTypes'
import { fetchQuestionnaireDisplay, getBundledQuestionnaireDisplay } from '../../lib/fhir/questionnaireDisplay'

function getQuestionnaireReference(item: ClinicalListItem) {
  return item.resource?.resourceType === 'QuestionnaireResponse'
    ? (item.resource as QuestionnaireResponse).questionnaire?.trim() || ''
    : ''
}

export function QuestionnaireResponsesSection({ baseUrl, bundle, items, enabled, incomplete, emptyMessage }: {
  baseUrl: string
  bundle: Bundle | null
  items: ClinicalListItem[]
  enabled: boolean
  incomplete: boolean
  emptyMessage: string
}) {
  const requests = useRef(new Map<string, Promise<string>>())
  const [fetchedLabels, setFetchedLabels] = useState<Map<string, string>>(() => new Map())
  const bundledLabels = useMemo(() => {
    const labels = new Map<string, string>()
    for (const item of items) {
      const reference = getQuestionnaireReference(item)
      if (reference && !labels.has(reference)) {
        labels.set(reference, getBundledQuestionnaireDisplay(bundle, baseUrl, reference))
      }
    }
    return labels
  }, [items, bundle, baseUrl])

  useEffect(() => {
    if (!enabled) return
    let cancelled = false

    async function loadLabels() {
      for (const [reference, bundledLabel] of bundledLabels) {
        if (cancelled) break
        if (bundledLabel) continue
        const key = `${baseUrl}|${reference}`
        let request = requests.current.get(key)
        if (!request) {
          request = fetchQuestionnaireDisplay(baseUrl, reference).catch(() => '')
          requests.current.set(key, request)
        }
        const label = await request
        if (!cancelled && label) {
          setFetchedLabels((current) => current.get(key) === label ? current : new Map(current).set(key, label))
        }
      }
    }

    void loadLabels()
    return () => { cancelled = true }
  }, [enabled, baseUrl, bundledLabels])

  const labelledItems = items.map((item) => {
    const reference = getQuestionnaireReference(item)
    const title = bundledLabels.get(reference) || fetchedLabels.get(`${baseUrl}|${reference}`)
    return title ? { ...item, title } : item
  })

  return <ClinicalSummarySection
    baseUrl={baseUrl}
    category="questionnaire-responses"
    incomplete={incomplete}
    title="Questionnaire Responses"
    items={labelledItems}
    emptyMessage={emptyMessage}
  />
}
