/** Records one completed nutrition intake with multiple foods and destination-local product references. */
import { useEffect, useRef, useState, type SubmitEvent } from 'react'
import type { Patient } from 'fhir/r4'
import { PatientFormHeader } from '../../components/PatientFormHeader'
import { SubmissionErrors, SubmissionForm, ValidationField } from '../../components/SubmissionForm'
import { TransferList } from '../../components/TransferList'
import { nutritionCatalog } from '../../igs/pacioPfe/nutritionCatalog'
import { calendarDateValue, localDateInputValue } from '../../lib/dateTime'
import { fetchPatient } from '../../lib/fhir/client'
import type { FormIssue } from '../../lib/formValidation'
import { setRouteNotification } from '../../lib/routing/routeNotification'
import { getRouteHref, navigateTo } from '../../lib/routing/routes'
import { DestinationServerField } from '../servers/DestinationServerField'
import { useSavedServers } from '../servers/useSavedServers'
import { createPatientNutritionIntake, type IntakeCreationProgress } from './createNutritionIntake'

const catalogByName = new Map(nutritionCatalog.map((product) => [product.name, product]))
const choices = [...nutritionCatalog].sort((a, b) => a.name.localeCompare(b.name)).map((product) => ({
  value: product.name, label: product.name,
}))

function occurrenceValue(date: string, time: string) {
  const day = calendarDateValue(date, 'intake date')
  if (!time) return day
  const value = new Date(`${day}T${time}:00`)
  const localTime = [value.getHours(), value.getMinutes()].map((part) => String(part).padStart(2, '0')).join(':')
  if (localTime !== time || localDateInputValue(value) !== day) throw new Error('Enter a valid local intake time.')
  return value.toISOString()
}

export function PatientNutritionIntakeCreatePage({ patientId }: { patientId: string }) {
  const { activeServer, savedServers } = useSavedServers()
  const sourceBaseUrl = activeServer?.baseUrl
  const [patient, setPatient] = useState<Patient | null>(null)
  const [destination, setDestination] = useState(sourceBaseUrl ?? '')
  const [date, setDate] = useState(localDateInputValue)
  const [time, setTime] = useState('')
  const [selected, setSelected] = useState<string[]>([])
  const [servings, setServings] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const progress = useRef<IntakeCreationProgress>({})
  const back = `/patients/${encodeURIComponent(patientId)}?view=clinical`

  useEffect(() => {
    if (!sourceBaseUrl) return
    let current = true
    fetchPatient(sourceBaseUrl, patientId).then((value) => { if (current) setPatient(value) }).catch((reason: unknown) => {
      if (current) setError(reason instanceof Error ? reason.message : 'Unable to load patient.')
    }).finally(() => { if (current) setLoading(false) })
    return () => { current = false }
  }, [sourceBaseUrl, patientId])

  function validate(): FormIssue[] {
    const issues: FormIssue[] = []
    try { calendarDateValue(date, 'intake date') } catch { issues.push({ field: 'intake-date', message: 'Enter a valid intake date.' }) }
    if (time && !issues.length) {
      try { occurrenceValue(date, time) } catch { issues.push({ field: 'intake-time', message: 'Enter a valid local intake time.' }) }
    }
    if (!selected.length) issues.push({ field: 'Foods and beverages', message: 'Select at least one food or beverage.' })
    for (const name of selected) {
      const value = Number(servings[name] ?? '1')
      if (!Number.isFinite(value) || value <= 0) issues.push({ field: name, message: `Enter a positive serving quantity for ${name}.` })
    }
    return issues
  }

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!patient || !sourceBaseUrl || !destination || progress.current.uncertain) return
    setSubmitting(true)
    setError('')
    try {
      const selections = selected.map((name) => ({ product: catalogByName.get(name)!, servings: Number(servings[name] ?? '1') }))
      await createPatientNutritionIntake({
        patient, sourceBaseUrl, destinationBaseUrl: destination, occurrence: occurrenceValue(date, time), selections,
      }, progress.current)
      const label = savedServers.find((server) => server.baseUrl === destination)?.label || destination
      setRouteNotification({ routeHref: getRouteHref(back), tone: 'success', message: `Nutrition intake created on ${label}.` })
      navigateTo(back)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to create the nutrition intake.')
    } finally {
      setSubmitting(false)
    }
  }

  if (!activeServer) return null
  const disabled = submitting || !patient || Boolean(progress.current.uncertain)
  return <section className="panel">
    <PatientFormHeader title="Create Nutrition Intake" patient={patient} serverLabel={activeServer.label}
      serverBaseUrl={activeServer.baseUrl} onBack={() => navigateTo(back)} backDisabled={submitting} />
    <SubmissionForm error={error} validate={validate} onSubmit={submit}>
      <DestinationServerField id="intake-destination" servers={savedServers} value={destination}
        disabled={disabled} resourceDescription="nutrition intake and any missing products" onChange={(value) => {
          progress.current = {}
          setError('')
          setDestination(value)
        }} />
      {loading ? <p className="info-banner">Loading patient…</p> : null}
      <SubmissionErrors error={error} />
      {patient ? <>
        <fieldset className="nutrition-form-fields" disabled={disabled} aria-label="Nutrition intake">
          <div className="device-repeat-row">
            <ValidationField field="intake-date" className="field-group">
              <label htmlFor="intake-date">Intake date</label>
              <input id="intake-date" type="date" value={date} required onChange={(event) => setDate(event.target.value)} />
            </ValidationField>
            <ValidationField field="intake-time" className="field-group">
              <label htmlFor="intake-time">Intake time (optional)</label>
              <input id="intake-time" type="time" value={time} onChange={(event) => setTime(event.target.value)} />
            </ValidationField>
          </div>
          <TransferList label="Foods and beverages" options={choices} values={selected} disabled={disabled} onChange={setSelected} />
          {selected.length > 0 ? <section aria-label="Consumed quantities">
            <h3>Consumed quantities</h3>
            {selected.map((name, index) => <ValidationField key={name} field={name} className="field-group">
              <label htmlFor={`intake-servings-${index}`}>{name} (servings)</label>
              <input id={`intake-servings-${index}`} type="number" step="any" value={servings[name] ?? '1'} required
                onChange={(event) => {
                  const value = event.currentTarget.value
                  setServings((previous) => ({ ...previous, [name]: value }))
                }} />
              <small className="helper-text">{catalogByName.get(name)?.serving}</small>
            </ValidationField>)}
          </section> : null}
        </fieldset>
        <button type="submit" className="primary-button toc-submit" disabled={disabled}>{submitting ? 'Creating…' : 'Create Nutrition Intake'}</button>
      </> : null}
    </SubmissionForm>
  </section>
}
