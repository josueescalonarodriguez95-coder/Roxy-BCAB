import { useState } from 'react'
import { Field, PageHeader, num } from '../components/ui'
import { useData } from '../data/DataContext'
import { store } from '../data/store'
import { authErrorText, MIN_PASSWORD } from './LoginScreen'
import type { Credential, Lang } from '../data/types'
import { useI18n } from '../i18n'

export function SettingsScreen() {
  const { t } = useI18n()
  const { profile, saveProfile, user } = useData()
  const [d, setD] = useState(profile)
  const [tax, setTax] = useState(profile.tax_rate ? String(profile.tax_rate) : '')
  const [saved, setSaved] = useState(false)
  const [busy, setBusy] = useState(false)

  return (
    <>
      <PageHeader title={t('settings.title')} subtitle={t('settings.subtitle')} />
      <form
        className="card form narrow"
        onSubmit={async (e) => {
          e.preventDefault()
          setBusy(true)
          try {
            await saveProfile({ ...d, display_name: d.display_name.trim(), tax_rate: Math.min(100, Math.max(0, num(tax))) })
            setSaved(true)
            setTimeout(() => setSaved(false), 2000)
          } finally {
            setBusy(false)
          }
        }}
      >
        <Field label={t('settings.name')}>
          <input value={d.display_name} onChange={(e) => setD({ ...d, display_name: e.target.value })} />
        </Field>
        <div className="form-row">
          <Field label={t('settings.credential')}>
            <select value={d.credential} onChange={(e) => setD({ ...d, credential: e.target.value as Credential })}>
              <option value="BCBA">BCBA</option>
              <option value="BCaBA">BCaBA</option>
              <option value="RBT">RBT</option>
            </select>
          </Field>
          <Field label={t('settings.certDate')}>
            <input
              type="date"
              value={d.certification_date ?? ''}
              onChange={(e) => setD({ ...d, certification_date: e.target.value || null })}
            />
          </Field>
        </div>
        <Field label={t('settings.language')}>
          <select value={d.language} onChange={(e) => setD({ ...d, language: e.target.value as Lang })}>
            <option value="en">English</option>
            <option value="es">Español</option>
          </select>
        </Field>
        <Field label={t('settings.taxRate')} hint={t('settings.taxRateHelp')}>
          <input inputMode="decimal" value={tax} onChange={(e) => setTax(e.target.value)} placeholder="0" />
        </Field>
        <div className="form-actions">
          {saved && <span className="muted">✓ {t('settings.saved')}</span>}
          <span className="spacer" />
          <button className="btn primary" disabled={busy}>
            {t('common.save')}
          </button>
        </div>
      </form>

      <ChangePassword email={user.email} />

      <section className="card narrow section">
        <h2>{t('settings.account')}</h2>
        <p className="muted">{user.email}</p>
        <button className="btn" onClick={() => store.signOut()}>
          {t('auth.signOut')}
        </button>
      </section>
    </>
  )
}

/** Change password: current password, then the new one twice. No emails or codes. */
function ChangePassword({ email }: { email: string }) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const [current, setCurrent] = useState('')
  const [p1, setP1] = useState('')
  const [p2, setP2] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)

  const close = () => {
    setOpen(false)
    setCurrent('')
    setP1('')
    setP2('')
    setError('')
  }

  return (
    <section className="card narrow section">
      <h2>{t('settings.security')}</h2>
      {!open ? (
        <>
          {done && <p className="pop-log ok">✓ {t('settings.passwordChanged')}</p>}
          <button
            className="btn"
            onClick={() => {
              setDone(false)
              setOpen(true)
            }}
          >
            🔒 {t('settings.changePassword')}
          </button>
        </>
      ) : (
        <form
          className="form"
          onSubmit={async (e) => {
            e.preventDefault()
            if (p1 !== p2) return setError(t('auth.passwordsDiffer'))
            if (p1 === current) return setError(t('auth.samePassword'))
            setBusy(true)
            setError('')
            try {
              await store.changePassword(email, current, p1)
              close()
              setDone(true)
            } catch (err) {
              const text = authErrorText(err, t)
              setError(text === t('auth.badLogin') ? t('settings.wrongCurrent') : text)
            } finally {
              setBusy(false)
            }
          }}
        >
          <Field label={t('settings.currentPassword')}>
            <input type="password" required autoFocus autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
          </Field>
          <Field label={t('settings.newPassword')} hint={t('settings.passwordHint', { n: MIN_PASSWORD })}>
            <input type="password" required minLength={MIN_PASSWORD} autoComplete="new-password" value={p1} onChange={(e) => setP1(e.target.value)} />
          </Field>
          <Field label={t('settings.newPassword2')}>
            <input type="password" required minLength={MIN_PASSWORD} autoComplete="new-password" value={p2} onChange={(e) => setP2(e.target.value)} />
          </Field>
          {error && <p className="error">{error}</p>}
          <div className="form-actions">
            <span className="spacer" />
            <button type="button" className="btn" onClick={close}>
              {t('common.cancel')}
            </button>
            <button className="btn primary" disabled={busy}>
              {t('settings.changePassword')}
            </button>
          </div>
        </form>
      )}
    </section>
  )
}
