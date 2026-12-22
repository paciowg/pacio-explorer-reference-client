/** Verifies the R4 cross-version payload and product reuse through the nutrition intake create workflow. */
import type { Basic, Patient } from 'fhir/r4'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { nutritionCatalog } from '../../igs/pacioPfe/nutritionCatalog'
import { buildNutritionProduct, consumedCalories, FHIR_TYPES, matchesNutritionProduct, readNutritionIntake, readNutritionProduct } from '../../igs/pacioPfe/nutritionIntake'
import { createPatientNutritionIntake, type IntakeCreationProgress } from './createNutritionIntake'

const base = 'https://example.test/fhir'
const patient: Patient = { resourceType: 'Patient', id: 'test-patient' }
const selections = ['Coffee', 'Granola with blueberries', 'Tropical fruit salad'].map((name, index) => ({
  product: nutritionCatalog.find((product) => product.name === name)!,
  servings: index === 1 ? 0.5 : 1,
}))
const input = { patient, sourceBaseUrl: base, destinationBaseUrl: base, occurrence: '2026-12-21', selections }
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/fhir+json' } })
afterEach(() => vi.unstubAllGlobals())

describe('nutrition intake creation', () => {
  it('reuses matching products, ignores a different serving, and records all foods in one intake', async () => {
    const coffee = selections[0].product
    const similar = { ...buildNutritionProduct({ ...coffee, serving: '1 cup (120 mL)' }), id: 'smaller-coffee' }
    const current = { ...buildNutritionProduct(coffee), id: 'coffee' }
    const products = new Map([['Basic/coffee', current], ['Basic/smaller-coffee', similar]])
    const writes: Basic[] = []
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
      expect(new URL(url).pathname).toBe('/fhir/Basic')
      if (init.method !== 'POST') {
        expect(new URL(url).searchParams.get('code')).toBe(`${FHIR_TYPES}|NutritionProduct`)
        return json({ resourceType: 'Bundle', type: 'searchset', entry: [similar, current].map((resource) => ({ resource })) })
      }
      const resource = JSON.parse(String(init.body)) as Basic
      writes.push(resource)
      const id = `created-${writes.length}`
      if (readNutritionProduct(resource)) products.set(`Basic/${id}`, { ...resource, id })
      return json({ ...resource, id }, 201)
    }))

    const result = await createPatientNutritionIntake(input, {})
    expect(nutritionCatalog).toHaveLength(41)
    expect(matchesNutritionProduct(similar, coffee)).toBe(false)
    expect(writes).toHaveLength(3)
    expect(result.subject?.reference).toBe('Patient/test-patient')
    expect(result.modifierExtension).toEqual([{ url: 'http://hl7.org/fhir/5.0/StructureDefinition/extension-NutritionIntake.status', valueCode: 'completed' }])
    const intake = readNutritionIntake(result)!
    expect(intake.occurrence).toBe('2026-12-21')
    expect(intake.items.map((item) => item.product?.reference)).toEqual(['Basic/coffee', 'Basic/created-1', 'Basic/created-2'])
    expect(intake.items.map((item) => item.amount?.value)).toEqual([1, 0.5, 1])
    const calories = intake.items.map((item) => consumedCalories(item, readNutritionProduct(products.get(item.product?.reference ?? ''))))
    expect(calories).toEqual([4, 135, 60])
    expect(consumedCalories(intake.items[0], undefined)).toBeUndefined()
    expect(consumedCalories({ ...intake.items[0], amount: { value: 10, unit: 'mL' } }, readNutritionProduct(current))).toBeUndefined()
  })

  it('keeps successfully created products available after a definite intake rejection', async () => {
    let productWrites = 0
    let intakeWrites = 0
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => {
      if (init.method !== 'POST') return json({ resourceType: 'Bundle', type: 'searchset', entry: [] })
      const resource = JSON.parse(String(init.body)) as Basic
      if (readNutritionProduct(resource)) return json({ ...resource, id: `product-${++productWrites}` }, 201)
      if (++intakeWrites === 1) return json({ resourceType: 'OperationOutcome', issue: [{ diagnostics: 'Rejected intake' }] }, 422)
      return json({ ...resource, id: 'intake' }, 201)
    }))
    const progress: IntakeCreationProgress = {}
    await expect(createPatientNutritionIntake(input, progress)).rejects.toThrow('Rejected intake')
    await expect(createPatientNutritionIntake(input, progress)).resolves.toMatchObject({ id: 'intake' })
    expect(productWrites).toBe(3)
  })
})
