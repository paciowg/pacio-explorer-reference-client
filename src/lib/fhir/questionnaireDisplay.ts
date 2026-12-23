/** Resolves Questionnaire definitions and their display labels from loaded resources or the active FHIR server. */
import type { Bundle, Questionnaire } from 'fhir/r4'
import { fetchQuestionnaire, getServerLocalQuestionnaireId } from './client'
import { searchResources } from './resourceTransport'

export function getQuestionnaireDisplay(questionnaire: Questionnaire) {
  return questionnaire.title?.trim() || questionnaire.code
    ?.map((coding) => coding.display?.trim())
    .find(Boolean) || ''
}

function* bundledQuestionnaires(bundle: Bundle | null, baseUrl: string, reference: string): Generator<Questionnaire, void> {
  const [canonical, version] = reference.split('|')
  const localId = getServerLocalQuestionnaireId(baseUrl, canonical)
  for (const entry of bundle?.entry ?? []) {
    if (entry.resource?.resourceType !== 'Questionnaire') continue
    const questionnaire = entry.resource as Questionnaire
    if (version && questionnaire.version !== version) continue
    if (questionnaire.url === canonical || entry.fullUrl === canonical || (localId && questionnaire.id === localId)) {
      yield questionnaire
    }
  }
}

export function getBundledQuestionnaire(bundle: Bundle | null, baseUrl: string, reference: string) {
  const first = bundledQuestionnaires(bundle, baseUrl, reference).next()
  return first.done ? undefined : first.value
}

export function getBundledQuestionnaireDisplay(bundle: Bundle | null, baseUrl: string, reference: string) {
  for (const questionnaire of bundledQuestionnaires(bundle, baseUrl, reference)) {
    const label = getQuestionnaireDisplay(questionnaire)
    if (label) return label
  }
  return ''
}

export async function resolveServerQuestionnaire(baseUrl: string, reference: string): Promise<Questionnaire | undefined> {
  const [canonical, version] = reference.split('|')
  if (!canonical || canonical.startsWith('#')) return

  const localId = getServerLocalQuestionnaireId(baseUrl, canonical)
  const local = localId ? await fetchQuestionnaire(baseUrl, localId).catch(() => null) : null
  if (local && (!version || local.version === version)) return local

  // A canonical can identify a definition stored on the active server without being a read URL.
  const url = local?.url || canonical
  const bundle = await searchResources(baseUrl, 'Questionnaire', { url, ...(version ? { version } : {}) })
  for (const entry of bundle.entry ?? []) {
    if (entry.resource?.resourceType !== 'Questionnaire') continue
    const questionnaire = entry.resource as Questionnaire
    if (questionnaire.url === url && (!version || version === questionnaire.version)) {
      return questionnaire
    }
  }
}

export async function fetchQuestionnaireDisplay(baseUrl: string, reference: string): Promise<string> {
  const questionnaire = await resolveServerQuestionnaire(baseUrl, reference)
  return questionnaire ? getQuestionnaireDisplay(questionnaire) : ''
}
