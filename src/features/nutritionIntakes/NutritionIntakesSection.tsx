/** Discovers patient-scoped nutrition intakes and resolves referenced products when a row is expanded. */
import { useEffect, useMemo, useState } from 'react'
import type { Basic, Bundle, Quantity } from 'fhir/r4'
import { ExpandableFhirResource } from '../../components/FhirResourceDetails'
import { PatientRecordList } from '../../components/PatientRecordList'
import { consumedCalories, FHIR_TYPES, readNutritionIntake, readNutritionProduct, type ConsumedItem } from '../../igs/pacioPfe/nutritionIntake'
import { compareClinicalDatesDesc } from '../../lib/dateTime'
import { createBundleIndex } from '../../lib/fhir/bundleIndex'
import { samePatient } from '../../lib/fhir/destinationPatient'
import { formatDate } from '../../lib/fhir/formatters'
import type { ResourceDetailGroup } from '../../lib/fhir/resourceDetails'
import { readServerResource, searchResources, serverResourceUrl } from '../../lib/fhir/resourceTransport'
import { normalizeBaseUrl } from '../../lib/fhir/url'
import { getRouteHref } from '../../lib/routing/routes'

type Intake = NonNullable<ReturnType<typeof readNutritionIntake>>
type Product = ReturnType<typeof readNutritionProduct>
const caloriesFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 })

function clinicalDate(intake: Intake) {
  return intake.occurrence ?? intake.period?.start ?? intake.period?.end
}

function occurrenceLabel(intake: Intake) {
  if (!intake.period) return clinicalDate(intake) ? formatDate(clinicalDate(intake)) : undefined
  const { start, end } = intake.period
  if (start && end) return `${formatDate(start)} – ${formatDate(end)}`
  if (start) return `From ${formatDate(start)}`
  if (end) return `Through ${formatDate(end)}`
}

function itemName(item: ConsumedItem, product?: Product) {
  return product?.name || item.product?.display || item.concept || item.product?.reference || item.type || 'Food or beverage'
}

function intakeTitle(intake: Intake) {
  return intake.title || (intake.items.length === 1 ? itemName(intake.items[0]) :
    `Nutrition intake · ${intake.items.length} items`)
}

function formatQuantity(quantity?: Quantity) {
  if (!quantity) return 'Unavailable'
  return [quantity.comparator, quantity.value, quantity.unit || quantity.code].filter((value) => value != null && value !== '').join(' ') || 'Unavailable'
}

function displayStatus(status: string | undefined) {
  switch (status) {
    case 'completed': return 'Completed'
    case 'in-progress': return 'In progress'
    case 'entered-in-error': return 'Entered in error'
    default: return 'Status cannot be interpreted'
  }
}

function IntakeRow({ intake, baseUrl, resolveProduct }: {
  intake: Intake
  baseUrl: string
  resolveProduct: (reference: string | undefined, owner: Basic) => Promise<Product>
}) {
  const [lookup, setLookup] = useState<{ intake: Intake; products: Product[] }>()
  const [requested, setRequested] = useState(false)
  const products = lookup?.intake === intake ? lookup.products : undefined
  useEffect(() => {
    if (!requested) return
    let current = true
    void Promise.all(intake.items.map((item) => resolveProduct(item.product?.reference, intake.resource))).then((products) => {
      if (current) setLookup({ intake, products })
    })
    return () => { current = false }
  }, [intake, requested, resolveProduct])

  const status = displayStatus(intake.status)
  const canSummarize = intake.status === 'completed' || intake.status === 'in-progress'
  const values = intake.items.map((item, index) => consumedCalories(item, products?.[index]))
  const total = values.reduce<number>((sum, value) => sum + (value ?? 0), 0)
  const complete = values.length > 0 && values.every((value) => value !== undefined) && Number.isFinite(total)
  const summary = products ? (complete ? `${caloriesFormat.format(total)} kcal` : 'Incomplete') : 'Loading product details…'
  const groups: ResourceDetailGroup[] = [{ fields: [
    { label: 'Status', values: [status] },
    ...(canSummarize ? [{ label: 'Calories', values: [summary] }] : []),
  ] }]
  if (canSummarize) intake.items.forEach((item, index) => {
    const product = products?.[index]
    groups.push({ title: itemName(item, product), fields: [
      { label: 'Consumed amount', values: [item.notConsumed ? 'Not consumed' : formatQuantity(item.amount)] },
      ...(item.rate ? [{ label: 'Rate', values: [formatQuantity(item.rate)] }] : []),
      ...(product?.serving ? [{ label: 'Serving size', values: [product.serving] }] : []),
      ...(product?.preparation ? [{ label: 'Preparation', values: [product.preparation] }] : []),
      ...(products && !product && item.product ? [{ label: 'Product details', values: ['Unavailable'] }] : []),
    ] })
  })

  return <ExpandableFhirResource title={intakeTitle(intake)} secondaryText={status}
    dateLabel="Occurrence" dateValue={occurrenceLabel(intake)} resource={intake.resource}
    details={{ groups }} showResourceType={false} baseUrl={baseUrl}
    onExpand={canSummarize && !requested ? () => setRequested(true) : undefined} />
}

export function NutritionIntakesSection({ baseUrl, patientId, bundle, enabled, fullList }: {
  baseUrl: string
  patientId: string
  bundle: Bundle | null
  enabled: boolean
  fullList: boolean
}) {
  const [search, setSearch] = useState<{ fullList: boolean; bundle?: Bundle; error?: string }>()
  const searchReady = search && (!fullList || search.fullList)
  useEffect(() => {
    if (!enabled || searchReady) return
    const controller = new AbortController()
    searchResources(baseUrl, 'Basic', { patient: `Patient/${patientId}`, code: `${FHIR_TYPES}|NutritionIntake` }, {
      maxResults: fullList ? Infinity : undefined, signal: controller.signal,
    }).then((bundle) => {
      if (!controller.signal.aborted) setSearch({ fullList, bundle })
    }).catch(() => {
      if (!controller.signal.aborted) setSearch({ fullList, error: 'Nutrition intake search is unavailable on this server.' })
    })
    return () => controller.abort()
  }, [baseUrl, enabled, fullList, patientId, searchReady])

  const index = useMemo(() => createBundleIndex(bundle ?? { resourceType: 'Bundle', type: 'collection' }, baseUrl), [baseUrl, bundle])
  const resolveProduct = useMemo(() => {
    const productReads = new Map<string, Promise<Product>>()
    const productPath = `${normalizeBaseUrl(baseUrl)}/Basic/`
    return async (reference: string | undefined, owner: Basic): Promise<Product> => {
      if (!reference) return undefined
      const local = readNutritionProduct(index.resolve(reference, owner))
      if (local) return local
      try {
        const url = serverResourceUrl(baseUrl, reference)
        if (!url.startsWith(productPath)) return undefined
        let lookup = productReads.get(url)
        if (!lookup) {
          lookup = readServerResource(baseUrl, reference).then(readNutritionProduct).catch(() => undefined)
          productReads.set(url, lookup)
        }
        return lookup
      } catch { return undefined }
    }
  }, [baseUrl, index])

  const items = useMemo(() => {
    const seen = new Set<string>()
    return [...(search?.bundle?.entry ?? []), ...(bundle?.entry ?? [])].flatMap(({ resource }) => {
      const item = readNutritionIntake(resource)
      if (!item) return []
      const subject = item.resource.subject?.reference
      const patient = index.resolve(subject, item.resource)
      if (!samePatient(baseUrl, patientId, subject) && !(patient?.resourceType === 'Patient' && patient.id === patientId &&
        subject?.startsWith('urn:'))) return []
      const id = item.resource.id
      if (id && seen.has(id)) return []
      if (id) seen.add(id)
      return [item]
    }).sort((a, b) => compareClinicalDatesDesc(clinicalDate(a), clinicalDate(b), a.resource.meta?.lastUpdated, b.resource.meta?.lastUpdated))
  }, [baseUrl, bundle, index, patientId, search?.bundle])

  return <PatientRecordList title="Nutrition Intakes" category="nutrition-intakes" items={items}
    status={enabled && !searchReady ? 'Loading nutrition intakes…' : undefined}
    warning={search?.error} incomplete={Boolean(search?.bundle?.link?.some((link) => link.relation === 'next')) || Boolean(search?.error)}
    columns={(intake) => [intakeTitle(intake), occurrenceLabel(intake), displayStatus(intake.status), ...intake.items.map((item) => itemName(item))]}
    renderItem={(intake) => <IntakeRow key={intake.resource.id || JSON.stringify(intake.resource)} intake={intake} baseUrl={baseUrl} resolveProduct={resolveProduct} />}
    footer={<div className="clinical-section-footer"><a className="secondary-button outline compact"
      href={getRouteHref(`/patients/${encodeURIComponent(patientId)}/nutrition-intakes/new`)}>Create Nutrition Intake</a></div>} />
}
