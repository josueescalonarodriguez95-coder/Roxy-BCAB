import { useState } from 'react'
import { Badge, Empty, Field, Modal, PageHeader, num as parseNum } from '../components/ui'
import { useData } from '../data/DataContext'
import { SERVICE_KINDS, type Client, type ServiceKind } from '../data/types'
import { SchemaOutdatedError } from '../data/store'
import { authorizationUsage, makeIsDone, weekOf } from '../lib/authorization'
import { useNow } from '../lib/useNow'
import { useI18n } from '../i18n'
import { daysBetween, rangeFor, today } from '../lib/dates'
import { AUTH_WARNING_DAYS } from '../lib/warnings'

type Draft = Omit<Client, 'id'> & { id?: string }

export function ClientsScreen() {
  const { t, num, fmt } = useI18n()
  const { clients, companies, hour_entries, supervisees, events, save, remove, clientName, companyName } = useData()
  // Re-checks every minute, so a session counts as soon as its end time passes.
  const now = useNow()
  const isDone = makeIsDone(events, now)
  const [draft, setDraft] = useState<Draft | null>(null)
  const month = rangeFor('month', today())
  const week = weekOf(today())

  const blank = (): Draft => ({
    first_name: '',
    last_name: '',
    company_id: companies.find((c) => c.active)?.id ?? null,
    auth_start: null,
    auth_end: null,
    active: true,
    notes: '',
  })

  const sorted = [...clients].sort((a, b) => Number(b.active) - Number(a.active) || a.first_name.localeCompare(b.first_name))

  return (
    <>
      <PageHeader
        title={t('clients.title')}
        subtitle={t('clients.subtitle')}
        action={
          <button className="btn primary" disabled={companies.length === 0} onClick={() => setDraft(blank())}>
            {t('clients.add')}
          </button>
        }
      />
      {companies.length === 0 && <p className="muted">{t('clients.needCompany')}</p>}
      {clients.length === 0 ? (
        <Empty>{t('common.empty')}</Empty>
      ) : (
        <div className="grid cards">
          {sorted.map((c) => {
            const color = companies.find((co) => co.id === c.company_id)?.color ?? '#ccc'
            const hours = hour_entries
              .filter((h) => h.client_id === c.id && h.date >= month.start && h.date <= month.end)
              .reduce((s, h) => s + h.hours, 0)
            const left = c.auth_end ? daysBetween(today(), c.auth_end) : null
            const usage = authorizationUsage(c, hour_entries, today(), isDone)
            const rbts = supervisees.filter((s) => s.client_ids.includes(c.id))
            return (
              <button key={c.id} className="card person-card" style={{ borderTopColor: color }} onClick={() => setDraft(c)}>
                <strong className="card-title">{clientName(c)}</strong>
                <span className="muted">{companyName(c.company_id)}</span>
                <span className="muted small">{t('clients.hoursMonth', { h: num(hours) })}</span>
                <span className="small client-rbts">
                  {rbts.length ? (
                    <>
                      <span className="muted">{t('clients.rbts')}: </span>
                      {rbts.map((s) => s.name).join(', ')}
                    </>
                  ) : (
                    <span className="muted">{t('clients.noRbt')}</span>
                  )}
                </span>
                <span className="row-gap">
                  {!c.active ? (
                    <Badge tone="muted">{t('common.inactive')}</Badge>
                  ) : left === null ? (
                    <Badge tone="notice">{t('clients.authNone')}</Badge>
                  ) : left < 0 ? (
                    <Badge tone="urgent">{t('clients.authEnded')}</Badge>
                  ) : (
                    <Badge tone={left <= AUTH_WARNING_DAYS ? 'attention' : 'ok'}>{t('clients.authLeft', { days: left })}</Badge>
                  )}
                </span>
                {usage.length > 0 && (
                  <span className="auth-usage">
                    <span className="auth-week">
                      {t('clients.thisWeek', { range: `${fmt(week.start, { month: 'short', day: 'numeric' })} – ${fmt(week.end, { month: 'short', day: 'numeric' })}` })}
                    </span>
                    {usage.map((u) => (
                      <span key={u.kind} className={`auth-row ${u.met ? 'met' : ''}`}>
                        <span className="row-between">
                          <span className="auth-name">{t(`hours.${u.kind}`)}</span>
                          <span className="auth-nums">
                            {u.approved > 0 ? `${num(u.used)} / ${num(u.approved)} h ${t('clients.perWeek')}` : `${num(u.used + u.scheduled)} h`}
                          </span>
                        </span>
                        {u.approved > 0 && (
                          <span className="meter" aria-hidden="true">
                            <span style={{ width: `${u.pct}%` }} />
                          </span>
                        )}
                        <span className="auth-status small">
                          {u.approved <= 0 ? (
                            <span className="muted">{t('clients.noApproved')}</span>
                          ) : u.met ? (
                            <Badge tone="ok">✓ {t('clients.goalMet')}</Badge>
                          ) : (
                            <span className="muted">
                              {t('clients.hoursLeft', { h: num(u.remaining) })}
                              {u.scheduled > 0 && ` · ${t('clients.scheduled', { h: num(u.scheduled) })}`}
                            </span>
                          )}
                          {u.over > 0 && <Badge tone="attention">{t('clients.overApproved', { h: num(u.over) })}</Badge>}
                        </span>
                      </span>
                    ))}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      )}

      {draft && (
        <ClientForm
          draft={draft}
          onClose={() => setDraft(null)}
          onSave={async (d, rbtIds) => {
            const saved = await save('clients', d)
            // Keep each RBT's assigned clients in step with what was picked here.
            await Promise.all(
              supervisees.map((s) => {
                const has = s.client_ids.includes(saved.id)
                const want = rbtIds.includes(s.id)
                if (has === want) return null
                return save('supervisees', { ...s, client_ids: want ? [...s.client_ids, saved.id] : s.client_ids.filter((id) => id !== saved.id) })
              }),
            )
            setDraft(null)
          }}
          onDelete={
            draft.id
              ? async () => {
                  if (!confirm(t('common.confirmDelete'))) return
                  await remove('clients', draft.id!)
                  setDraft(null)
                }
              : undefined
          }
        />
      )}
    </>
  )
}

function ClientForm({
  draft,
  onClose,
  onSave,
  onDelete,
}: {
  draft: Draft
  onClose: () => void
  onSave: (d: Draft, rbtIds: string[]) => Promise<void>
  onDelete?: () => Promise<void>
}) {
  const { t } = useI18n()
  const { companies, supervisees, profile } = useData()
  const [rbtIds, setRbtIds] = useState(() => supervisees.filter((s) => draft.id && s.client_ids.includes(draft.id)).map((s) => s.id))
  const [d, setD] = useState(draft)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [approved, setApproved] = useState<Record<ServiceKind, string>>(() => {
    const a = draft.approved_hours ?? {}
    return Object.fromEntries(SERVICE_KINDS.map((k) => [k, a[k] ? String(a[k]) : ''])) as Record<ServiceKind, string>
  })

  return (
    <Modal title={draft.id ? `${draft.first_name} ${draft.last_name}` : t('clients.add')} onClose={onClose}>
      <form
        className="form"
        onSubmit={async (e) => {
          e.preventDefault()
          setBusy(true)
          setError('')
          const hours: Partial<Record<ServiceKind, number>> = {}
          for (const k of SERVICE_KINDS) if (parseNum(approved[k]) > 0) hours[k] = parseNum(approved[k])
          const out: Draft = { ...d, first_name: d.first_name.trim(), last_name: d.last_name.trim(), approved_hours: hours }
          // Leave the field out when nothing was ever approved: then saving still works on a
          // database that hasn't been updated with the approved_hours column yet.
          if (!Object.keys(hours).length && !Object.keys(draft.approved_hours ?? {}).length) delete out.approved_hours
          try {
            await onSave(out, rbtIds)
          } catch (err) {
            setError(err instanceof SchemaOutdatedError ? t('app.schemaOutdated') : err instanceof Error ? err.message : String(err))
          } finally {
            setBusy(false)
          }
        }}
      >
        <div className="form-row">
          <Field label={t('clients.firstName')}>
            <input required autoFocus value={d.first_name} onChange={(e) => setD({ ...d, first_name: e.target.value })} />
          </Field>
          <Field label={t('clients.lastName')}>
            <input value={d.last_name} onChange={(e) => setD({ ...d, last_name: e.target.value })} />
          </Field>
        </div>
        <Field label={t('common.company')}>
          <select value={d.company_id ?? ''} onChange={(e) => setD({ ...d, company_id: e.target.value || null })}>
            {companies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <div className="form-row">
          <Field label={t('clients.authStart')}>
            <input type="date" value={d.auth_start ?? ''} onChange={(e) => setD({ ...d, auth_start: e.target.value || null })} />
          </Field>
          <Field label={t('clients.authEnd')}>
            <input type="date" value={d.auth_end ?? ''} onChange={(e) => setD({ ...d, auth_end: e.target.value || null })} />
          </Field>
        </div>
        {profile.credential !== 'RBT' && supervisees.some((s) => s.active || rbtIds.includes(s.id)) && (
          <Field label={t('clients.rbtsField')} hint={t('clients.rbtsHint')}>
            <div className="chips">
              {supervisees
                .filter((s) => s.active || rbtIds.includes(s.id))
                .map((s) => {
                  const on = rbtIds.includes(s.id)
                  return (
                    <button
                      key={s.id}
                      type="button"
                      className={`chip ${on ? 'on' : ''}`}
                      aria-pressed={on}
                      onClick={() => setRbtIds(on ? rbtIds.filter((x) => x !== s.id) : [...rbtIds, s.id])}
                    >
                      {s.name}
                    </button>
                  )
                })}
            </div>
          </Field>
        )}
        <fieldset className="approved-box">
          <legend>{t('clients.approvedTitle')}</legend>
          <p className="field-hint">{t('clients.approvedHint')}</p>
          <div className="form-row">
            {SERVICE_KINDS.map((k) => (
              <Field key={k} label={t(`hours.${k}`)}>
                <input
                  inputMode="decimal"
                  placeholder="0"
                  value={approved[k]}
                  onChange={(e) => setApproved({ ...approved, [k]: e.target.value })}
                />
              </Field>
            ))}
          </div>
        </fieldset>
        <Field label={t('common.notes')}>
          <textarea rows={2} value={d.notes} onChange={(e) => setD({ ...d, notes: e.target.value })} />
        </Field>
        {error && <p className="error" style={{ whiteSpace: 'pre-wrap' }}>{error}</p>}
        <label className="check">
          <input type="checkbox" checked={d.active} onChange={(e) => setD({ ...d, active: e.target.checked })} />
          {t('common.active')}
        </label>
        <div className="form-actions">
          {onDelete && (
            <button type="button" className="btn danger" onClick={onDelete}>
              {t('common.delete')}
            </button>
          )}
          <span className="spacer" />
          <button type="button" className="btn" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button className="btn primary" disabled={busy}>
            {t('common.save')}
          </button>
        </div>
      </form>
    </Modal>
  )
}
