/** Provides generic resource writes, searches, and same-server reference reads without IG-specific rules. */
import type { Bundle, OperationOutcome, Resource } from 'fhir/r4'
import { normalizeBaseUrl } from './url'

export class FhirCreateError extends Error {
  uncertain: boolean
  constructor(message: string, uncertain: boolean) { super(message); this.uncertain = uncertain }
}

/** Creates a resource once and requires a trustworthy destination identity before permitting dependent writes. */
export async function createResourceWithOutcome<T extends Resource>(baseUrl: string, resource: T): Promise<T> {
  try {
    const response = await fetch(`${normalizeBaseUrl(baseUrl)}/${resource.resourceType}`, { method: 'POST', cache: 'no-store',
      headers: { Accept: 'application/fhir+json', 'Content-Type': 'application/fhir+json', Prefer: 'return=representation' }, body: JSON.stringify(resource) })
    const raw = await response.text()
    let body: Resource | { issue?: { diagnostics?: string; details?: { text?: string } }[] } | null = null
    try { body = raw ? JSON.parse(raw) : null } catch { throw new FhirCreateError(`Unreadable ${resource.resourceType} response. Verify the destination before retrying.`, response.ok || response.status >= 500 || response.status === 408) }
    if (!response.ok) {
      const outcome = body as { issue?: { diagnostics?: string; details?: { text?: string } }[] } | null
      throw new FhirCreateError(outcome?.issue?.[0]?.diagnostics || outcome?.issue?.[0]?.details?.text || `FHIR write failed (${response.status}).`, response.status >= 500 || response.status === 408)
    }
    if (body && 'resourceType' in body && body.resourceType === resource.resourceType && /^[A-Za-z0-9.-]{1,64}$/.test(body.id || '')) return body as T
    const location = response.headers.get('location') || response.headers.get('content-location') || ''
    let reference = ''
    try { reference = serverResourceUrl(baseUrl, location).slice(normalizeBaseUrl(baseUrl).length + 1) } catch { /* An accepted write without a trustworthy identity must not be repeated. */ }
    const match = reference.match(new RegExp(`^${resource.resourceType}/([A-Za-z0-9.-]+)(?:/_history/[^/]+)?$`))
    if (!match) throw new FhirCreateError(`Server accepted ${resource.resourceType} without a usable same-server id. Verify the destination before retrying.`, true)
    return { ...resource, id: match[1] }
  } catch (error) {
    if (error instanceof FhirCreateError) throw error
    throw new FhirCreateError(error instanceof Error ? error.message : 'Write interrupted.', true)
  }
}

async function parse(response: Response) {
  const text = await response.text()
  const body = text ? JSON.parse(text) : null
  if (!response.ok) throw new Error(body?.issue?.[0]?.diagnostics || body?.issue?.[0]?.details?.text || `FHIR request failed with status ${response.status}.`)
  return body
}

export type ResourceSearchOptions = { maxResults?: number; previous?: Bundle; signal?: AbortSignal; strict?: boolean }

export async function searchResources(baseUrl: string, resourceType: string, parameters: Record<string, string> = {}, options: ResourceSearchOptions = {}): Promise<Bundle> {
  const init: RequestInit = { cache: 'no-store', headers: { Accept: 'application/fhir+json', ...(options.strict ? { Prefer: 'handling=strict' } : {}) }, signal: options.signal }
  const firstUrl = `${normalizeBaseUrl(baseUrl)}/${resourceType}?${new URLSearchParams({ _count: '200', ...parameters })}`
  let bundle = options.previous ?? await parse(await fetch(firstUrl, init)) as Bundle
  if (bundle?.resourceType !== 'Bundle') throw new Error(`The server did not return a ${resourceType} search Bundle.`)
  const entries = [...(bundle.entry ?? [])]
  let next = bundle.link?.find((link) => link.relation === 'next')?.url
  const base = new URL(`${normalizeBaseUrl(baseUrl)}/`)
  const basePath = base.pathname.replace(/\/+$/, '')
  const seen = new Set<string>()
  let currentUrl = firstUrl
  function paginationUrl(link: string) {
    // HAPI can supply its base-level pagination endpoint as a query alone.
    const isBasePage = link.startsWith('?') && new URLSearchParams(link).has('_getpages')
    return new URL(link, isBasePage ? base : currentUrl)
  }
  while (next && entries.length < (options.maxResults ?? 500)) {
    const page = paginationUrl(next)
    const url = page.href
    if (page.origin !== base.origin || (page.pathname !== basePath && !page.pathname.startsWith(`${basePath}/`)) || seen.has(url)) throw new Error('Unsupported resource-search pagination link.')
    seen.add(url)
    bundle = await parse(await fetch(url, init)) as Bundle
    if (bundle?.resourceType !== 'Bundle') throw new Error('The server did not return a search Bundle.')
    entries.push(...(bundle.entry ?? []))
    currentUrl = url
    next = bundle.link?.find((link) => link.relation === 'next')?.url
  }
  return { resourceType: 'Bundle', type: 'searchset', entry: entries, ...(next ? { link: [{ relation: 'next', url: paginationUrl(next).href }] } : {}) }
}

export async function submitFhirTransaction(baseUrl: string, transaction: Bundle): Promise<void> {
  const result = await parse(await fetch(normalizeBaseUrl(baseUrl), {
    method: 'POST',
    cache: 'no-store',
    headers: { Accept: 'application/fhir+json', 'Content-Type': 'application/fhir+json' },
    body: JSON.stringify(transaction),
  })) as Bundle | null
  if (result?.resourceType !== 'Bundle' || result.type !== 'transaction-response' ||
      result.entry?.length !== transaction.entry?.length) {
    throw new Error('The server did not confirm the complete FHIR transaction.')
  }
  for (const entry of result.entry ?? []) {
    if (!/^2\d\d(?:\s|$)/.test(entry.response?.status ?? '')) {
      const outcome = entry.response?.outcome as OperationOutcome | undefined
      const issue = outcome?.issue?.[0]
      throw new Error(issue?.diagnostics || issue?.details?.text || 'The server did not confirm every entry in the FHIR transaction.')
    }
  }
}

export function serverResourceUrl(baseUrl: string, reference: string): string {
  const base = normalizeBaseUrl(baseUrl)
  const relative = reference.startsWith(`${base}/`) ? reference.slice(base.length + 1) : reference.replace(/^\//, '')
  if (!/^[A-Z][A-Za-z]+\/[A-Za-z0-9.-]+(?:\/_history\/[A-Za-z0-9.-]+)?$/.test(relative)) throw new Error('Resource reference is not on the selected server.')
  return `${base}/${relative}`
}

export async function readServerResource(baseUrl: string, reference: string): Promise<Resource> {
  const url = serverResourceUrl(baseUrl, reference)
  const resource = await parse(await fetch(url, { cache: 'no-store', headers: { Accept: 'application/fhir+json' } })) as Resource
  const type = url.slice(normalizeBaseUrl(baseUrl).length + 1).split('/')[0]
  if (resource?.resourceType !== type) throw new Error(`The server did not return a ${type} resource.`)
  return resource
}

export async function createResource<T extends Resource>(baseUrl: string, resource: T): Promise<T> {
  const response = await fetch(`${normalizeBaseUrl(baseUrl)}/${resource.resourceType}`, {
    method: 'POST', cache: 'no-store', headers: { Accept: 'application/fhir+json', 'Content-Type': 'application/fhir+json', Prefer: 'return=representation' },
    body: JSON.stringify(resource),
  })
  const body = await parse(response) as T | null
  if (body?.resourceType === resource.resourceType && body.id) return body
  const location = response.headers.get('location') || response.headers.get('content-location') || ''
  const id = location.match(new RegExp(`(?:^|/)${resource.resourceType}/([^/?]+)(?:/_history/[^/?]+)?(?:[/?]|$)`))?.[1]
  if (!id) throw new Error(`The server accepted the ${resource.resourceType}, but did not return its id. Verify the destination before retrying.`)
  return { ...resource, id: decodeURIComponent(id) }
}

export class FhirUpdateError extends Error {
  readonly uncertain: boolean
  constructor(message: string, uncertain: boolean) { super(message); this.uncertain = uncertain }
}

/** Updates an existing identity without concurrency headers; callers must preserve fields outside their editing scope. */
export async function updateResource<T extends Resource>(baseUrl: string, resource: T): Promise<T> {
  if (!resource.id || !/^[A-Za-z0-9.-]{1,64}$/.test(resource.id)) throw new FhirUpdateError('An existing resource id is required for update.', false)
  const url = serverResourceUrl(baseUrl, `${resource.resourceType}/${resource.id}`)
  try {
    const response = await fetch(url, { method: 'PUT', cache: 'no-store',
      headers: { Accept: 'application/fhir+json', 'Content-Type': 'application/fhir+json', Prefer: 'return=representation' },
      body: JSON.stringify(resource) })
    const raw = await response.text()
    let body: T | { resourceType?: string; issue?: { diagnostics?: string; details?: { text?: string } }[] } | null
    try { body = raw ? JSON.parse(raw) : null }
    catch { throw new FhirUpdateError('The server returned an unreadable update response.', response.ok || response.status >= 500 || response.status === 408) }
    if (!response.ok) {
      const outcome = body as { issue?: { diagnostics?: string; details?: { text?: string } }[] } | null
      throw new FhirUpdateError(outcome?.issue?.[0]?.diagnostics || outcome?.issue?.[0]?.details?.text || `FHIR update failed (${response.status}).`, response.status >= 500 || response.status === 408)
    }
    // PUT already identifies the resource, so a successful empty response needs no Location header.
    if (!body || body.resourceType === 'OperationOutcome') return resource
    if (body.resourceType !== resource.resourceType || !('id' in body) || body.id !== resource.id) throw new FhirUpdateError('The server accepted the update but returned an unexpected resource identity.', true)
    return body as T
  } catch (error) {
    if (error instanceof FhirUpdateError) throw error
    throw new FhirUpdateError(error instanceof Error ? error.message : 'Update interrupted.', true)
  }
}
