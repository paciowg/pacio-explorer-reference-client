/** Resolves destination-local products and patient identity before creating one completed intake. */
import type { Basic, Patient } from 'fhir/r4'
import { buildNutritionIntake, buildNutritionProduct, FHIR_TYPES, matchesNutritionProduct, type NutritionCatalogProduct } from '../../igs/pacioPfe/nutritionIntake'
import { ensureDestinationPatient } from '../../lib/fhir/destinationPatient'
import { createResourceWithOutcome, FhirCreateError, searchResources } from '../../lib/fhir/resourceTransport'

type IntakeSelection = { product: NutritionCatalogProduct; servings: number }

export type IntakeCreationProgress = { patientId?: string; products?: Map<string, Basic>; uncertain?: boolean }

export async function createPatientNutritionIntake(input: {
  patient: Patient
  sourceBaseUrl: string
  destinationBaseUrl: string
  occurrence: string
  selections: IntakeSelection[]
}, progress: IntakeCreationProgress) {
  const { destinationBaseUrl, selections } = input
  if (progress.uncertain) throw new Error('Verify the previous save on the destination before submitting again.')
  if (!selections.length || selections.some(({ servings }) => !Number.isFinite(servings) || servings <= 0)) {
    throw new Error('Select at least one food or beverage and enter positive serving quantities.')
  }

  const bundle = await searchResources(destinationBaseUrl, 'Basic', { code: `${FHIR_TYPES}|NutritionProduct` }, { maxResults: Infinity })
  const existing = (bundle.entry ?? []).map(({ resource }) => resource)
  if (!progress.patientId) {
    progress.patientId = (await ensureDestinationPatient(input)).patient.id
  }
  if (!progress.patientId) throw new Error('The destination Patient has no id.')

  const created = progress.products ??= new Map()
  const items = []
  for (const selection of selections) {
    const { product } = selection
    const match = created.get(product.name) ?? existing.find((resource) => matchesNutritionProduct(resource, product))
    try {
      const saved = match ?? await createResourceWithOutcome(destinationBaseUrl, buildNutritionProduct(product))
      if (!saved.id) throw new Error(`No destination id was returned for ${product.name}.`)
      if (!match) created.set(product.name, saved)
      items.push({ ...selection, productId: saved.id })
    } catch (error) {
      progress.uncertain = error instanceof FhirCreateError && error.uncertain
      throw new Error(`Unable to save ${product.name}. ${error instanceof Error ? error.message : ''}`.trim())
    }
  }

  try {
    return await createResourceWithOutcome(destinationBaseUrl, buildNutritionIntake(progress.patientId, input.occurrence, items))
  } catch (error) {
    progress.uncertain = error instanceof FhirCreateError && error.uncertain
    throw new Error(`Unable to save the nutrition intake. ${error instanceof Error ? error.message : ''}`.trim())
  }
}
