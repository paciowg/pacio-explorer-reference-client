/** Shares the current patient category route with list sections while they remain mounted across navigation. */
import { createContext, type MouseEvent } from 'react'
import type { AppRoute } from '../lib/routing/routes'

export type PatientRecordRoute = Extract<AppRoute, { name: 'patientRecords' }>

export const PatientRecordListContext = createContext<{
  patientId: string
  records?: PatientRecordRoute
  status?: string
  warning?: string
  openCategory?: (event: MouseEvent<HTMLAnchorElement>) => void
} | null>(null)
