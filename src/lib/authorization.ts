import { SERVICE_KINDS, type Client, type HourEntry, type HourKind, type ISODate, type ServiceKind } from '../data/types'

/** How one approved service of a client's authorization is going. */
export interface ServiceUsage {
  kind: ServiceKind
  approved: number
  /** Hours already done (dates up to today). */
  used: number
  /** Hours on the calendar for later dates, still inside the authorization. */
  scheduled: number
  remaining: number
  /** 0–100 of the approved hours already done. */
  pct: number
  /** The approved hours have all been done. */
  met: boolean
  /** Done + scheduled go past what was approved. */
  over: number
}

const round2 = (n: number) => Math.round(n * 100) / 100

/** Older versions saved session hours as "clinical". */
function serviceOf(kind: HourKind): ServiceKind | null {
  if (kind === 'clinical') return 'session'
  return (SERVICE_KINDS as HourKind[]).includes(kind) ? (kind as ServiceKind) : null
}

/**
 * Hours used of each service the client has approved, inside the authorization dates
 * (auth_start – auth_end; an open end counts everything on that side).
 */
export function authorizationUsage(client: Client, hours: HourEntry[], asOf: ISODate): ServiceUsage[] {
  const approved = client.approved_hours ?? {}
  const inAuth = (d: ISODate) => (!client.auth_start || d >= client.auth_start) && (!client.auth_end || d <= client.auth_end)
  const rows = hours.filter((h) => h.client_id === client.id && inAuth(h.date))

  return SERVICE_KINDS.filter((k) => (approved[k] ?? 0) > 0).map((kind) => {
    const mine = rows.filter((h) => serviceOf(h.kind) === kind)
    const used = round2(mine.filter((h) => h.date <= asOf).reduce((s, h) => s + h.hours, 0))
    const scheduled = round2(mine.filter((h) => h.date > asOf).reduce((s, h) => s + h.hours, 0))
    const total = approved[kind]!
    return {
      kind,
      approved: total,
      used,
      scheduled,
      remaining: Math.max(0, round2(total - used)),
      pct: Math.min(100, Math.round((used / total) * 100)),
      met: used >= total,
      over: Math.max(0, round2(used + scheduled - total)),
    }
  })
}
