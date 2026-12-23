/** Owns QuestionnaireResponse headings and the conversion action inside the shared clinical list. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Bundle, Questionnaire, QuestionnaireResponse } from 'fhir/r4'
import { ClinicalSummarySection } from '../../components/ClinicalSummarySection'
import type { ClinicalListItem } from '../../components/clinicalTypes'
import { getBundledQuestionnaireDisplay, getQuestionnaireDisplay, resolveServerQuestionnaire } from '../../lib/fhir/questionnaireDisplay'
import { submitFhirTransaction } from '../../lib/fhir/resourceTransport'
import { prepareQuestionnaireAssessmentConversion } from './questionnaireAssessmentConversion'

type AssessmentState =
  | { status: 'checking' | 'existing' | 'created' }
  | { status: 'unavailable'; message: string }
  | { status: 'ready' | 'creating'; transaction: Bundle; error?: string }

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
  const requests = useRef(new Map<string, Promise<Questionnaire | undefined>>())
  const busy = useRef(new Set<string>())
  const [assessments, setAssessments] = useState<Map<string, AssessmentState>>(() => new Map())
  const [fetchedLabels, setFetchedLabels] = useState<Map<string, string>>(() => new Map())

  const loadQuestionnaire = useCallback((reference: string) => {
    const key = `${baseUrl}|${reference}`
    let request = requests.current.get(key)
    if (!request) {
      request = resolveServerQuestionnaire(baseUrl, reference).catch((error: unknown) => {
        requests.current.delete(key)
        throw error
      })
      requests.current.set(key, request)
    }
    return request
  }, [baseUrl])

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
        const questionnaire = await loadQuestionnaire(reference).catch(() => undefined)
        const label = questionnaire ? getQuestionnaireDisplay(questionnaire) : ''
        if (!cancelled && label) {
          setFetchedLabels((current) => current.get(key) === label ? current : new Map(current).set(key, label))
        }
      }
    }

    void loadLabels()
    return () => { cancelled = true }
  }, [enabled, baseUrl, bundledLabels, loadQuestionnaire])

  function updateAssessment(key: string, state: AssessmentState) {
    setAssessments((current) => new Map(current).set(key, state))
  }

  async function checkConversion(resource: QuestionnaireResponse) {
    if (!enabled || resource.status !== 'completed' || !resource.id) return
    const key = `${baseUrl}|${resource.id}`
    if (assessments.has(key) || busy.current.has(key)) return
    busy.current.add(key)
    updateAssessment(key, { status: 'checking' })
    try {
      const transaction = await prepareQuestionnaireAssessmentConversion(baseUrl, bundle, { ...resource, id: resource.id }, loadQuestionnaire)
      updateAssessment(key, transaction ? { status: 'ready', transaction } : { status: 'existing' })
    } catch (error) {
      updateAssessment(key, { status: 'unavailable', message: error instanceof Error ? error.message : 'Unable to check this response for conversion.' })
    } finally {
      busy.current.delete(key)
    }
  }

  async function createAssessments(key: string, transaction: Bundle) {
    if (busy.current.has(key)) return
    busy.current.add(key)
    updateAssessment(key, { status: 'creating', transaction })
    try {
      await submitFhirTransaction(baseUrl, transaction)
      updateAssessment(key, { status: 'created' })
    } catch (error) {
      updateAssessment(key, { status: 'ready', transaction, error: error instanceof Error ? error.message : 'Unable to create PFE assessments.' })
    } finally {
      busy.current.delete(key)
    }
  }

  function renderAssessmentAction(resource: QuestionnaireResponse) {
    const key = `${baseUrl}|${resource.id}`
    const state = assessments.get(key)
    if (!state) return null
    if (state.status === 'checking') return <span role="status">Checking conversion eligibility…</span>
    if (state.status === 'existing') return <span role="status">PFE assessments already exist for this response.</span>
    if (state.status === 'created') return <span role="status">PFE assessments created.</span>
    if (state.status === 'unavailable') return <span role="status">{state.message}</span>
    if (state.status !== 'ready' && state.status !== 'creating') return null
    return <>
      {state.error ? <div className="error-banner" role="alert">{state.error}</div> : null}
      <button type="button" className="secondary-button outline compact" disabled={state.status === 'creating'}
        onClick={() => void createAssessments(key, state.transaction)}>
        {state.status === 'creating' ? 'Creating PFE Assessments…' : 'Create PFE Assessments'}
      </button>
    </>
  }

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
    onItemExpand={(resource) => { if (resource.resourceType === 'QuestionnaireResponse') void checkConversion(resource as QuestionnaireResponse) }}
    renderItemFooter={(resource) => resource.resourceType === 'QuestionnaireResponse' ? renderAssessmentAction(resource as QuestionnaireResponse) : null}
  />
}
