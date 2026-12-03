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

/** Change password: a code goes to her email first, then she picks the new password. */
function ChangePassword({ email }: { email: string }) {
  const { t } = useI18n()
  const [step, setStep] = useState<'idle' | 'code' | 'done'>('idle')
  const [code, setCode] = useState('')
  const [p1, setP1] = useState('')
  const [p2, setP2] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const sendCode = async () => {
    setBusy(true)
    setError('')
    try {
      await store.sendChangePasswordCode()
      setStep('code')
    } catch (err) {
      setError(authErrorText(err, t))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="card narrow section">
      <h2>{t('settings.security')}</h2>
      {step === 'idle' && (
        <>
          <p className="muted">{t('settings.changePasswordHelp', { email })}</p>
          <button className="btn" disabled={busy} onClick={sendCode}>
            🔒 {t('settings.changePassword')}
          </button>
        </>
      )}
      {step === 'code' && (
        <form
          className="form"
          onSubmit={async (e) => {
            e.preventDefault()
            if (p1 !== p2) return setError(t('auth.passwordsDiffer'))
            setBusy(true)
            setError('')
            try {
              await store.updatePassword(p1, code.trim())
              setStep('done')
              setCode('')
              setP1('')
              setP2('')
            } catch (err) {
              setError(authErrorText(err, t))
            } finally {
              setBusy(false)
            }
          }}
        >
          <p className="banner">{t('auth.codeSent', { email })}</p>
          <Field label={t('auth.code')} hint={t('auth.codeHint')}>
            <input
              className="code-input"
              required
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6,10}"
              maxLength={10}
              placeholder="123456"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
            />
          </Field>
          <Field label={t('auth.newPassword')} hint={t('auth.passwordHint', { n: MIN_PASSWORD })}>
            <input type="password" required minLength={MIN_PASSWORD} autoComplete="new-password" value={p1} onChange={(e) => setP1(e.target.value)} />
          </Field>
          <Field label={t('auth.password2')}>
            <input type="password" required minLength={MIN_PASSWORD} autoComplete="new-password" value={p2} onChange={(e) => setP2(e.target.value)} />
          </Field>
          <div className="form-actions">
            <button type="button" className="btn link" disabled={busy} onClick={sendCode}>
              {t('auth.resend')}
            </button>
            <span className="spacer" />
            <button type="button" className="btn" onClick={() => setStep('idle')}>
              {t('common.cancel')}
            </button>
            <button className="btn primary" disabled={busy}>
              {t('auth.savePassword')}
            </button>
          </div>
        </form>
      )}
      {step === 'done' && <p className="pop-log ok">✓ {t('settings.passwordChanged')}</p>}
      {error && <p className="error">{error}</p>}
    </section>
  )
}
