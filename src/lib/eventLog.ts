import type { CalendarEvent, Client, Company, HourKind, Supervisee } from '../data/types'

/**
 * What a calendar event logs automatically.
 *
 * Every service (session, assessment, parent training, supervision) lands in Hours with its own
 * type, paid at the company's hourly rate. Supervision also lands in the Supervision tab, for the
 * BACB 5% count.
 */
export interface LogPlan {
  hourKind: HourKind | null
  /** Company the hours go to: the one picked, else the client's, the supervisee's, or the only one. */
  companyId: string | null
  /** Client the hours count for (their weekly approved hours): the one picked, or for a
   *  supervision, the supervisee's only assigned client. */
  clientId: string | null
  /** A supervision with no client: its hours don't count toward any client's approved hours. */
  noClient: boolean
  supervision: boolean
  missing: ('company' | 'supervisee')[]
}

const HOUR_KIND: Partial<Record<CalendarEvent['kind'], HourKind>> = {
  session: 'session',
  assessment: 'assessment',
  parent_training: 'parent_training',
  supervision: 'supervision',
  // Event types from older versions that still log their hours.
  meeting: 'admin',
  admin: 'admin',
}

export function logPlan(
  e: Pick<CalendarEvent, 'kind' | 'company_id' | 'client_id' | 'supervisee_id'>,
  ctx: { clients: Client[]; companies: Company[]; supervisees: Supervisee[] },
): LogPlan {
  const hourKind = HOUR_KIND[e.kind] ?? null
  const supervision = e.kind === 'supervision'
  const active = ctx.companies.filter((c) => c.active)
  const assigned = supervision ? (ctx.supervisees.find((s) => s.id === e.supervisee_id)?.client_ids ?? []).filter((id) => ctx.clients.some((c) => c.id === id)) : []
  const clientId = e.client_id ?? (assigned.length === 1 ? assigned[0] : null)
  const companyId =
    e.company_id ??
    ctx.clients.find((c) => c.id === clientId)?.company_id ??
    ctx.supervisees.find((s) => s.id === e.supervisee_id)?.company_id ??
    (active.length === 1 ? active[0].id : null)
  const missing: LogPlan['missing'] = []
  if (hourKind && !companyId) missing.push('company')
  if (supervision && !e.supervisee_id) missing.push('supervisee')
  return { hourKind, companyId, clientId, noClient: supervision && !clientId, supervision, missing }
}
