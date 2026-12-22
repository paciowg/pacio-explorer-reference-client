/** Builds and interprets PFE nutrition profiles as R4 Basic resources using the branch's HL7 cross-version extensions. */
import type { Basic, CodeableConcept, Extension, Quantity, Reference, Resource } from 'fhir/r4'
import { getCodeableConceptText } from '../../lib/fhir/formatters'

export const FHIR_TYPES = 'http://hl7.org/fhir/fhir-types'
const PFE = 'http://hl7.org/fhir/us/pacio-pfe/StructureDefinition/pfe-'
const R5 = 'http://hl7.org/fhir/5.0/StructureDefinition/'
const DATATYPE = 'http://hl7.org/fhir/StructureDefinition/_datatype'
const SNOMED = 'http://snomed.info/sct'
const UCUM = 'http://unitsofmeasure.org'
const SERVING = { unit: 'serving', system: UCUM, code: '{serving}' } as const

type NutritionType = 'NutritionIntake' | 'NutritionProduct'
const INTAKE = 'NutritionIntake'
const PRODUCT = 'NutritionProduct'
const profiles = { [INTAKE]: `${PFE}nutrition-intake`, [PRODUCT]: `${PFE}nutrition-product` }
const extensionUrl = (type: NutritionType, name: string) => `${R5}extension-${type}.${name}`
const nested = (extension: Extension | undefined, url: string) => extension?.extension?.find((child) => child.url === url)
const datatype: Extension = { url: DATATYPE, valueString: 'CodeableReference' }

const nutrientDefinitions = [
  { code: '226887002', label: 'Energy', unit: 'kcal' },
  { code: '88878007', label: 'Protein', unit: 'g' },
  { code: '2331003', label: 'Carbohydrate', unit: 'g' },
  { code: '256674009', label: 'Fat', unit: 'g' },
  { code: '116272000', label: 'Dietary fiber', unit: 'g' },
  { code: '39972003', label: 'Sodium', unit: 'mg' },
] as const

export type NutrientValues = [energy: number, protein: number, carbohydrate: number, fat: number, fiber: number, sodium: number]
export type NutritionCatalogProduct = {
  name: string
  kind: 'food' | 'beverage'
  serving: string
  preparation: string
  nutrients: NutrientValues
}

function foodType(kind: NutritionCatalogProduct['kind']): CodeableConcept {
  const coding = kind === 'beverage' ? { code: '226465004', display: 'Drinks' } : { code: '255620007', display: 'Foods' }
  return { coding: [{ system: SNOMED, ...coding }] }
}

export function isNutritionBasic(resource: Resource | undefined, type: NutritionType): resource is Basic {
  if (resource?.resourceType !== 'Basic') return false
  const hasProfile = resource.meta?.profile?.some((profile) =>
    [profiles[type], `${R5}profile-${type}`].includes(profile.split('|')[0]))
  const types = (resource as Basic).code?.coding?.filter((coding) => coding.system === FHIR_TYPES) ?? []
  return types.length ? types.every((coding) => coding.code === type) : Boolean(hasProfile)
}

function nutritionBasic(type: NutritionType, status: string): Basic {
  return {
    resourceType: 'Basic',
    meta: { profile: [profiles[type]] },
    code: { coding: [{ system: FHIR_TYPES, code: type }] },
    modifierExtension: [{ url: extensionUrl(type, 'status'), valueCode: status }],
  }
}

function readStatus(resource: Basic, type: NutritionType) {
  const modifiers = resource.modifierExtension ?? []
  return modifiers.length === 1 && modifiers[0].url === extensionUrl(type, 'status') ? modifiers[0].valueCode : undefined
}

function characteristic(label: string, value: string): Extension {
  return { url: extensionUrl(PRODUCT, 'characteristic'), extension: [
    { url: 'type', valueCodeableConcept: { text: label } },
    { url: 'value', valueString: value },
  ] }
}

export function buildNutritionProduct(product: NutritionCatalogProduct): Basic {
  return {
    ...nutritionBasic(PRODUCT, 'active'),
    extension: [
      { url: extensionUrl(PRODUCT, 'code'), valueCodeableConcept: { text: product.name, ...(product.name === 'Coffee'
        ? { coding: [{ system: SNOMED, code: '29263009', display: 'Coffee' }] } : {}) } },
      { url: extensionUrl(PRODUCT, 'category'), valueCodeableConcept: foodType(product.kind) },
      characteristic('Serving size', product.serving),
      characteristic('Preparation', product.preparation),
      ...nutrientDefinitions.map(({ code, label, unit }, index) => ({
        url: extensionUrl(PRODUCT, 'nutrient'),
        extension: [
          { url: 'item', extension: [datatype, { url: 'concept', valueCodeableConcept: { coding: [{ system: SNOMED, code, display: label }] } }] },
          { url: 'amount', valueRatio: {
            numerator: { value: product.nutrients[index], system: UCUM, code: unit, unit },
            denominator: { value: 1, ...SERVING },
          } },
        ],
      } satisfies Extension)),
    ],
  }
}

export function buildNutritionIntake(patientId: string, occurrence: string, items: readonly {
  product: NutritionCatalogProduct
  productId: string
  servings: number
}[]): Basic {
  if (!patientId || !occurrence || !items.length || items.some(({ productId, servings }) => !productId || !Number.isFinite(servings) || servings <= 0)) {
    throw new Error('A patient, occurrence, and products with positive quantities are required.')
  }
  return {
    ...nutritionBasic(INTAKE, 'completed'),
    subject: { reference: `Patient/${patientId}` },
    extension: [
      { url: extensionUrl(INTAKE, 'occurrence'), valueDateTime: occurrence },
      { url: extensionUrl(INTAKE, 'recorded'), valueDateTime: new Date().toISOString() },
      ...items.map(({ product, productId, servings }): Extension => ({
        url: extensionUrl(INTAKE, 'consumedItem'),
        extension: [
          { url: 'type', valueCodeableConcept: foodType(product.kind) },
          { url: 'nutritionProduct', extension: [
            datatype, { url: 'reference', valueReference: { reference: `Basic/${productId}`, display: product.name } },
          ] },
          { url: 'amount', valueQuantity: { value: servings, ...SERVING } },
        ],
      })),
    ],
  }
}

const normalizeText = (value: string | undefined) => value?.trim().replace(/\s+/g, ' ').toLowerCase()
const isServing = (quantity: Quantity) => quantity.code || quantity.system
  ? quantity.system === UCUM && quantity.code === SERVING.code
  : ['serving', 'servings'].includes(normalizeText(quantity.unit) || '')

export function readNutritionProduct(resource: Resource | undefined) {
  if (!isNutritionBasic(resource, PRODUCT)) return undefined
  const extensions = resource.extension ?? []
  const characteristicValue = (label: string) => nested(extensions.find((extension) =>
    extension.url === extensionUrl(PRODUCT, 'characteristic') &&
    normalizeText(getCodeableConceptText(nested(extension, 'type')?.valueCodeableConcept)) === label), 'value')?.valueString
  const nutrients = nutrientDefinitions.map(({ code, unit }) => {
    const nutrients = extensions.filter((extension) => extension.url === extensionUrl(PRODUCT, 'nutrient') &&
      nested(nested(extension, 'item'), 'concept')?.valueCodeableConcept?.coding?.some((coding) => coding.system === SNOMED && coding.code === code))
    if (nutrients.length !== 1) return undefined
    const amounts = nutrients[0].extension?.filter((extension) => extension.url === 'amount') ?? []
    if (amounts.length !== 1) return undefined
    const ratio = amounts[0].valueRatio
    const numerator = ratio?.numerator
    const denominator = ratio?.denominator
    if (numerator?.value == null || !Number.isFinite(numerator.value) || numerator.value < 0 || numerator.comparator ||
        (numerator.code || numerator.system ? numerator.system !== UCUM || numerator.code !== unit : numerator.unit !== unit) ||
        denominator?.value == null || !Number.isFinite(denominator.value) || denominator.value <= 0 || denominator.comparator || !isServing(denominator)) return undefined
    const amount = numerator.value / denominator.value
    return Number.isFinite(amount) ? amount : undefined
  })
  return {
    name: getCodeableConceptText(extensions.find((value) => value.url === extensionUrl(PRODUCT, 'code'))?.valueCodeableConcept) ||
      nested(extensions.find((value) => value.url === extensionUrl(PRODUCT, 'instance')), 'name')?.valueString,
    serving: characteristicValue('serving size'),
    preparation: characteristicValue('preparation'),
    status: readStatus(resource, PRODUCT),
    nutrients,
  }
}

export function matchesNutritionProduct(resource: Resource | undefined, product: NutritionCatalogProduct): resource is Basic & { id: string } {
  if (!resource?.id) return false
  const existing = readNutritionProduct(resource)
  return existing?.status === 'active' && normalizeText(existing.name) === normalizeText(product.name) &&
    normalizeText(existing.serving) === normalizeText(product.serving) &&
    normalizeText(existing.preparation) === normalizeText(product.preparation) &&
    existing.nutrients.every((value, index) => value === product.nutrients[index])
}

export type ConsumedItem = {
  type: string
  concept: string
  product?: Reference
  amount?: Quantity
  rate?: Quantity
  notConsumed?: boolean
}

export function readNutritionIntake(resource: Resource | undefined) {
  if (!isNutritionBasic(resource, INTAKE)) return undefined
  const extension = (name: string) => resource.extension?.find((value) => value.url === extensionUrl(INTAKE, name))
  const occurrence = extension('occurrence')
  return {
    resource,
    status: readStatus(resource, INTAKE),
    occurrence: occurrence?.valueDateTime,
    period: occurrence?.valuePeriod,
    title: getCodeableConceptText(extension('code')?.valueCodeableConcept),
    items: (resource.extension ?? []).filter((value) => value.url === extensionUrl(INTAKE, 'consumedItem')).map((value): ConsumedItem => {
      const product = nested(value, 'nutritionProduct')
      return {
        type: getCodeableConceptText(nested(value, 'type')?.valueCodeableConcept),
        concept: getCodeableConceptText(nested(product, 'concept')?.valueCodeableConcept),
        product: nested(product, 'reference')?.valueReference,
        amount: nested(value, 'amount')?.valueQuantity,
        rate: nested(value, 'rate')?.valueQuantity,
        notConsumed: nested(value, 'notConsumed')?.valueBoolean,
      }
    }),
  }
}

export function consumedCalories(item: ConsumedItem, product: ReturnType<typeof readNutritionProduct>) {
  if (item.notConsumed) return 0
  const amount = item.amount
  const energy = product?.nutrients[0]
  if ((product?.status !== 'active' && product?.status !== 'inactive') || energy == null ||
      amount?.value == null || !Number.isFinite(amount.value) || amount.value < 0 || !isServing(amount) ||
      amount.comparator) return undefined
  const calories = amount.value * energy
  return Number.isFinite(calories) ? calories : undefined
}
