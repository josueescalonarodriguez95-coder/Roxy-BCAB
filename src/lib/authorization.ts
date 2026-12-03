import { SERVICE_KINDS, type CalendarEvent, type Client, type HourEntry, type HourKind, type ISODate, type ServiceKind } from '../data/types'
import { eventEnded, startOfWeek } from './calendar'
import { addDays } from './dates'

/**
 * Approved hours are per WEEK (Sunday–Saturday, like the calendar): insurance approves, e.g.,
 * 20 h of sessions a week for the authorization period.
 */

/** How one approved service is going in a given week. */
export interface ServiceUsage {
  kind: ServiceKind
  /** Approved hours per week. */
  approved: number
  /** Hours already done this week (calendar events whose end time has passed). */
  used: number
  /** Hours on the calendar later this week, not done yet. */
  scheduled: number
  remaining: number
  /** 0–100 of the week's approved hours already done. */
  pct: number
  /** This week's approved hours have all been done. */
  met: boolean
  /** Done + scheduled this week go past what was approved. */
  over: number
}

export interface WeekOver {
  kind: ServiceKind
  /** Sunday that starts the week. */
  week: ISODate
  over: number
}

const round2 = (n: number) => Math.round(n * 100) / 100

/** Older versions saved session hours as "clinical". */
function serviceOf(kind: HourKind): ServiceKind | null {
  if (kind === 'clinical') return 'session'
  return (SERVICE_KINDS as HourKind[]).includes(kind) ? (kind as ServiceKind) : null
}

function inAuth(client: Client, d: ISODate): boolean {
  return (!client.auth_start || d >= client.auth_start) && (!client.auth_end || d <= client.auth_end)
}

function approvedOf(client: Client) {
  const approved = client.approved_hours ?? {}
  return SERVICE_KINDS.filter((k) => (approved[k] ?? 0) > 0).map((k) => ({ kind: k, hours: approved[k]! }))
}

/** Hours of one service for the client in [start, end], only inside the authorization dates. */
function sum(client: Client, hours: HourEntry[], kind: ServiceKind, start: ISODate, end: ISODate, keep: (h: HourEntry) => boolean = () => true): number {
  return round2(
    hours
      .filter((h) => h.client_id === client.id && serviceOf(h.kind) === kind && h.date >= start && h.date <= end && inAuth(client, h.date) && keep(h))
      .reduce((s, h) => s + h.hours, 0),
  )
}

/**
 * Tells whether an hour entry is already worked: one from the calendar once its event's end time
 * has passed; one added by hand once its day has come.
 */
export function makeIsDone(events: CalendarEvent[], now: Date = new Date()): (h: HourEntry) => boolean {
  const byEntry = new Map(events.filter((e) => e.hour_entry_id).map((e) => [e.hour_entry_id!, e]))
  const todayISO = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  return (h) => {
    const ev = byEntry.get(h.id)
    return ev ? eventEnded(ev, now) : h.date <= todayISO
  }
}

/** The week (Sunday–Saturday) that contains `asOf`. */
export function weekOf(asOf: ISODate): { start: ISODate; end: ISODate } {
  const start = startOfWeek(asOf)
  return { start, end: addDays(start, 6) }
}

/** This week's progress for each service the client has approved hours for. */
export function authorizationUsage(client: Client, hours: HourEntry[], asOf: ISODate, isDone: (h: HourEntry) => boolean): ServiceUsage[] {
  const { start, end } = weekOf(asOf)
  const approved = client.approved_hours ?? {}
  return SERVICE_KINDS.flatMap((kind) => {
    const total = approved[kind] ?? 0
    const used = sum(client, hours, kind, start, end, isDone)
    const scheduled = sum(client, hours, kind, start, end, (h) => !isDone(h))
    // Services with nothing approved still show up when they have hours this week, so a logged
    // supervision is never invisible just because its approval wasn't filled in.
    if (total <= 0) {
      return used + scheduled > 0
        ? [{ kind, approved: 0, used, scheduled, remaining: 0, pct: 0, met: false, over: 0 }]
        : []
    }
    return [{
      kind,
      approved: total,
      used,
      scheduled,
      remaining: Math.max(0, round2(total - used)),
      pct: Math.min(100, Math.round((used / total) * 100)),
      met: used >= total,
      over: Math.max(0, round2(used + scheduled - total)),
    }]
  })
}

/**
 * Weeks (this one and the next `weeksAhead`) where done + scheduled hours of a service go past the
 * weekly approval, so she can fix the calendar before it happens.
 */
export function overApprovedWeeks(client: Client, hours: HourEntry[], asOf: ISODate, weeksAhead = 8): WeekOver[] {
  const out: WeekOver[] = []
  const first = startOfWeek(asOf)
  for (let w = 0; w <= weeksAhead; w++) {
    const start = addDays(first, w * 7)
    if (client.auth_end && start > client.auth_end) break
    for (const { kind, hours: total } of approvedOf(client)) {
      const over = round2(sum(client, hours, kind, start, addDays(start, 6)) - total)
      if (over > 0) out.push({ kind, week: start, over })
    }
  }
  return out
}
