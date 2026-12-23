/** Checks for previously converted assessments and prepares one same-server FHIR transaction per response. */
import type { Bundle, BundleEntry, Observation, Questionnaire, QuestionnaireResponse } from 'fhir/r4'
import { buildPfeAssessments, pfeCollectionProfile, pfeSingleObservationProfile } from '../../igs/pacioPfe/assessmentObservations'
import { getBundledQuestionnaire, resolveServerQuestionnaire } from '../../lib/fhir/questionnaireDisplay'
import { searchResources, serverResourceUrl } from '../../lib/fhir/resourceTransport'

function containsAssessments(bundle: Bundle | null, baseUrl: string, responseId: string) {
  const sourceUrl = serverResourceUrl(baseUrl, `QuestionnaireResponse/${responseId}`)
  return bundle?.entry?.some(({ resource }) => {
    if (resource?.resourceType !== 'Observation') return false
    const observation = resource as Observation
    const isPfe = observation.meta?.profile?.some((profile) => {
      const canonical = profile.split('|')[0]
      return canonical === pfeCollectionProfile || canonical === pfeSingleObservationProfile
    })
    return isPfe && observation.derivedFrom?.some(({ reference }) => {
      if (!reference) return false
      try {
        return serverResourceUrl(baseUrl, reference).replace(/\/_history\/[^/]+$/, '') === sourceUrl
      } catch {
        return false
      }
    })
  }) ?? false
}

export async function prepareQuestionnaireAssessmentConversion(
  baseUrl: string,
  bundle: Bundle | null,
  response: QuestionnaireResponse & { id: string },
  loadQuestionnaire = (reference: string) => resolveServerQuestionnaire(baseUrl, reference),
): Promise<Bundle | null> {
  if (containsAssessments(bundle, baseUrl, response.id)) return null
  const search = await searchResources(baseUrl, 'Observation', {
    'derived-from': `QuestionnaireResponse/${response.id}`,
  }, { strict: true })
  if (containsAssessments(search, baseUrl, response.id)) return null
  if (search.link?.some(({ relation }) => relation === 'next')) {
    throw new Error('The server returned an incomplete search for existing PFE assessments.')
  }

  const reference = response.questionnaire?.trim()
  if (!reference) throw new Error('This response does not reference a Questionnaire.')
  const questionnaire = reference.startsWith('#')
    ? response.contained?.find((resource): resource is Questionnaire =>
      resource.resourceType === 'Questionnaire' && resource.id === reference.slice(1))
    : getBundledQuestionnaire(bundle, baseUrl, reference) ?? await loadQuestionnaire(reference)
  if (!questionnaire) throw new Error('The referenced Questionnaire could not be found.')
  const { collection, members } = buildPfeAssessments(response, questionnaire)

  function createEntry(observation: Observation, key: string): BundleEntry {
    const system = 'https://pacioproject.org/explorer/pfe-assessment'
    const identifier = { system, value: `${response.id}:${key}` }
    const resource: Observation = { ...observation, identifier: [identifier] }
    return {
      fullUrl: `urn:uuid:${crypto.randomUUID()}`,
      resource,
      request: {
        method: 'POST',
        url: 'Observation',
        ifNoneExist: new URLSearchParams({ identifier: `${system}|${identifier.value}` }).toString(),
      },
    }
  }

  const entries = members.map((member, index) => createEntry(member, String(index + 1)))
  entries.push(createEntry({
    ...collection,
    hasMember: entries.map(({ fullUrl }) => ({ reference: fullUrl })),
  }, 'collection'))
  return { resourceType: 'Bundle', type: 'transaction', entry: entries }
}
