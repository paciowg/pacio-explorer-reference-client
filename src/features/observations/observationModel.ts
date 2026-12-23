/** Builds patient-scoped Observation groups and category choices from the search pages already loaded. */
import type { Bundle, Observation, Resource } from 'fhir/r4'
import { compareClinicalDatesDesc } from '../../lib/dateTime'
import { createBundleIndex } from '../../lib/fhir/bundleIndex'
import { samePatient } from '../../lib/fhir/destinationPatient'
import { getResourceTimestamp } from '../../lib/fhir/resourceTimestamp'

export const vitalSignsCategory = 'http://terminology.hl7.org/CodeSystem/observation-category|vital-signs'
const disabilityStatusCategory = 'https://globalalliantinc.com/enhancing-oncology-model/CodeSystem/eom-observation-category|patient-reported-disability-status'

type CategoryChoice = { value: string; label: string }
type ObservationNode = {
  resource: Observation
  timestamp: ReturnType<typeof getResourceTimestamp>
  categories: CategoryChoice[]
  members: ObservationNode[]
  unavailableMembers: number
  contained: boolean
}

export type ObservationRow = Omit<ObservationNode, 'members'> & { members: ObservationRow[] }

export function observationCategoryLabel(value: string) {
  if (value === vitalSignsCategory) return 'Vital signs'
  if (value === disabilityStatusCategory) return 'Patient-reported disability status'
  return value.slice(value.lastIndexOf('|') + 1)
}

function categoryChoices(observation: Observation): CategoryChoice[] {
  return (observation.category ?? []).flatMap((category) => (category.coding ?? []).flatMap((coding) => {
    if (!coding.code) return []
    const value = `${coding.system ?? ''}|${coding.code}`
    const preferred = value === vitalSignsCategory || value === disabilityStatusCategory
    const label = preferred ? observationCategoryLabel(value) : coding.display || category.text || coding.code
    return [{ value, label }]
  }))
}

function compareNodes(a: ObservationNode, b: ObservationNode) {
  return compareClinicalDatesDesc(a.timestamp.dateValue, b.timestamp.dateValue, a.resource.meta?.lastUpdated, b.resource.meta?.lastUpdated)
}

export function buildObservationModel(bundle: Bundle, baseUrl: string, patientId: string) {
  const index = createBundleIndex(bundle, baseUrl)
  const observations = new Map<string, Observation>()
  function belongsToPatient(observation: Observation) {
    const reference = observation.subject?.reference
    if (samePatient(baseUrl, patientId, reference)) return true
    const subject = reference?.startsWith('urn:') ? index.resolve(reference) : undefined
    return subject?.resourceType === 'Patient' && subject.id === patientId
  }

  for (const { resource } of bundle.entry ?? []) {
    if (resource?.resourceType !== 'Observation' || !resource.id) continue
    const observation = resource as Observation
    if (belongsToPatient(observation)) observations.set(resource.id, observation)
  }
  const nodes = new Map<Observation, ObservationNode>()
  const linked = new Set<ObservationNode>()

  function resolveMember(reference: string | undefined, owner: Observation): Resource | undefined {
    if (!reference) return undefined
    const normalized = reference.replace(/^\//, '')
    const resource = index.resolve(normalized, owner)
    if (resource) return resource
    const versioned = /^(.*)\/_history\/([^/]+)$/.exec(normalized)
    if (!versioned) return undefined
    const current = index.resolve(versioned[1], owner)
    return current?.meta?.versionId === versioned[2] ? current : undefined
  }

  function addNode(resource: Observation, container?: Observation): ObservationNode {
    const existing = nodes.get(resource)
    if (existing) return existing
    const node: ObservationNode = {
      resource, timestamp: getResourceTimestamp(resource, false), categories: categoryChoices(resource),
      members: [], unavailableMembers: 0, contained: Boolean(container),
    }
    nodes.set(resource, node)
    for (const { reference } of resource.hasMember ?? []) {
      const owner = container ?? resource
      const member = resolveMember(reference, owner)
      if (member?.resourceType === 'Observation') {
        const observation = member as Observation
        const contained = Boolean(reference?.startsWith('#'))
        const patientMember = contained
          ? !observation.subject || belongsToPatient(observation)
          : Boolean(observation.id && observations.get(observation.id) === observation)
        if (patientMember) {
          const child = addNode(observation, contained ? owner : undefined)
          if (!node.members.includes(child)) node.members.push(child)
          linked.add(child)
          continue
        }
      }
      node.unavailableMembers += 1
    }
    return node
  }

  const entries = Array.from(observations.values(), (resource) => addNode(resource)).sort(compareNodes)
  const categories = new Map<string, string>()
  for (const node of nodes.values()) {
    for (const { value, label } of node.categories) {
      if (!categories.has(value) || categories.get(value) === observationCategoryLabel(value)) categories.set(value, label)
    }
  }
  return { entries, linked, categories }
}

export function filterObservationRows(model: ReturnType<typeof buildObservationModel>, category: string): ObservationRow[] {
  const visited = new Set<ObservationNode>()
  const path = new Set<ObservationNode>()
  const rows: ObservationRow[] = []
  function row(node: ObservationNode): ObservationRow | undefined {
    if (path.has(node)) return undefined
    visited.add(node)
    path.add(node)
    const members = node.members.map(row).filter((member): member is ObservationRow => Boolean(member))
    path.delete(node)
    if (category && !members.length && !node.categories.some(({ value }) => value === category)) return undefined
    return { ...node, members }
  }

  function append(node: ObservationNode) {
    const result = row(node)
    if (result) rows.push(result)
  }
  model.entries.filter((node) => !model.linked.has(node)).forEach(append)
  // A reference cycle can leave the affected records with no natural root.
  for (const node of model.entries) {
    if (!visited.has(node)) append(node)
  }
  return rows.sort(compareNodes)
}
