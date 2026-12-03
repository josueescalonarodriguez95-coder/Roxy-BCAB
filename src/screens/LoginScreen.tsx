import { useState } from 'react'
import { LangSwitch } from '../components/LangSwitch'
import { Field } from '../components/ui'
import { APP_NAME, DEDICATION } from '../config'
import { store } from '../data/store'
import { useI18n } from '../i18n'

/** Minimum length for any new password. */
export const MIN_PASSWORD = 8

type Mode =
  | 'in' // email + password
  | 'up' // create an account
  | 'confirm' // code that confirms a new account
  | 'forgot' // email to send a reset code to
  | 'reset' // reset code

/** Turns an auth error into something she can act on. */
export function authErrorText(err: unknown, t: ReturnType<typeof useI18n>['t']): string {
  const text = err instanceof Error ? err.message : String(err)
  // "Failed to fetch" means the browser never reached Supabase: almost always a wrong
  // VITE_SUPABASE_URL. Show which address the app is using so it can be checked.
  if (/fetch|network|load failed/i.test(text)) return t('auth.networkError', { host: store.host || '—' })
  if (/expired|invalid.*(otp|token|code)|token.*(expired|invalid)|c[oó]digo inv/i.test(text)) return t('auth.badCode')
  if (/invalid login credentials/i.test(text)) return t('auth.badLogin')
  if (/rate limit|too many|security purposes/i.test(text)) return t('auth.tooMany')
  if (/email not confirmed/i.test(text)) return t('auth.notConfirmed')
  return text
}

export function LoginScreen() {
  const { t } = useI18n()
  const [mode, setMode] = useState<Mode>('in')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [password2, setPassword2] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ kind: 'error' | 'info'; text: string } | null>(null)

  const go = (m: Mode, msg: typeof message = null) => {
    setMode(m)
    setMessage(msg)
    setCode('')
  }

  const run = async (fn: () => Promise<void>) => {
    setBusy(true)
    setMessage(null)
    try {
      await fn()
    } catch (err) {
      setMessage({ kind: 'error', text: authErrorText(err, t) })
    } finally {
      setBusy(false)
    }
  }

  const resend = () =>
    run(async () => {
      if (mode === 'confirm') await store.resendSignupCode(email.trim())
      else await store.sendPasswordResetCode(email.trim())
      setMessage({ kind: 'info', text: t('auth.codeResent', { email: email.trim() }) })
    })

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const mail = email.trim()
    void run(async () => {
      if (mode === 'in') {
        await store.signIn(mail, password)
      } else if (mode === 'up') {
        if (password !== password2) throw new Error(t('auth.passwordsDiffer'))
        const { needsConfirmation } = await store.signUp(mail, password)
        if (needsConfirmation) go('confirm', { kind: 'info', text: t('auth.codeSent', { email: mail }) })
      } else if (mode === 'confirm') {
        await store.verifySignupCode(mail, code.trim())
      } else if (mode === 'forgot') {
        await store.sendPasswordResetCode(mail)
        go('reset', { kind: 'info', text: t('auth.codeSent', { email: mail }) })
      } else if (mode === 'reset') {
        // Signs her in in "choose a new password" mode (the app then shows that screen).
        await store.verifyPasswordResetCode(mail, code.trim())
      }
    })
  }

  const title: Record<Mode, string> = {
    in: t('auth.signIn'),
    up: t('auth.signUp'),
    confirm: t('auth.confirmTitle'),
    forgot: t('auth.forgotTitle'),
    reset: t('auth.resetTitle'),
  }

  return (
    <div className="center-screen login">
      <div className="bg-blobs" aria-hidden="true">
        <span />
        <span />
        <span />
        <span />
      </div>
      <div className="card narrow login-card">
        <div className="row-between">
          <div className="logo">
            <span className="logo-mark">◆</span> {APP_NAME}
          </div>
          <LangSwitch />
        </div>
        {DEDICATION && <p className="dedication">{DEDICATION}</p>}
        {mode === 'in' && <p className="muted">{t('auth.tagline')}</p>}

        {store.demo && mode === 'in' && (
          <>
            <p className="banner">{t('app.demoBanner')}</p>
            <button className="btn primary block" onClick={() => store.signIn('', '')}>
              {t('auth.demoEnter')}
            </button>
          </>
        )}

        <form className="form" onSubmit={submit}>
          {mode !== 'in' && <h2 className="login-step">{title[mode]}</h2>}

          {(mode === 'in' || mode === 'up' || mode === 'forgot') && (
            <Field label={t('auth.email')} hint={mode === 'forgot' ? t('auth.forgotHint') : undefined}>
              <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </Field>
          )}

          {(mode === 'in' || mode === 'up') && (
            <Field label={t('auth.password')} hint={mode === 'up' ? t('auth.passwordHint', { n: MIN_PASSWORD }) : undefined}>
              <input
                type="password"
                required
                minLength={mode === 'up' ? MIN_PASSWORD : 6}
                autoComplete={mode === 'in' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </Field>
          )}
          {mode === 'up' && (
            <Field label={t('auth.password2')}>
              <input type="password" required minLength={MIN_PASSWORD} autoComplete="new-password" value={password2} onChange={(e) => setPassword2(e.target.value)} />
            </Field>
          )}

          {(mode === 'confirm' || mode === 'reset') && (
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
          )}

          {message && <p className={message.kind === 'error' ? 'error' : 'banner'}>{message.text}</p>}

          <button className="btn primary block" disabled={busy}>
            {mode === 'in'
              ? t('auth.signIn')
              : mode === 'up'
                ? t('auth.signUp')
                : mode === 'forgot'
                  ? t('auth.sendCode')
                  : t('auth.verify')}
          </button>

          {(mode === 'confirm' || mode === 'reset') && (
            <button type="button" className="btn link" disabled={busy} onClick={resend}>
              {t('auth.resend')}
            </button>
          )}
          {mode === 'in' && (
            <button type="button" className="btn link" onClick={() => go('forgot')}>
              {t('auth.forgot')}
            </button>
          )}
          {mode === 'in' && (
            <button type="button" className="btn link" onClick={() => go('up')}>
              {t('auth.toSignUp')}
            </button>
          )}
          {mode !== 'in' && (
            <button type="button" className="btn link" onClick={() => go('in')}>
              ← {t('auth.backToSignIn')}
            </button>
          )}
        </form>
      </div>
    </div>
  )
}

/** After a reset code or reset link: she picks the new password before using the app. */
export function NewPasswordScreen() {
  const { t } = useI18n()
  const [p1, setP1] = useState('')
  const [p2, setP2] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  return (
    <div className="center-screen login">
      <div className="card narrow login-card">
        <div className="logo">
          <span className="logo-mark">◆</span> {APP_NAME}
        </div>
        <h2 className="login-step">{t('auth.newPasswordTitle')}</h2>
        <form
          className="form"
          onSubmit={async (e) => {
            e.preventDefault()
            if (p1 !== p2) return setError(t('auth.passwordsDiffer'))
            setBusy(true)
            setError('')
            try {
              await store.updatePassword(p1)
            } catch (err) {
              setError(authErrorText(err, t))
            } finally {
              setBusy(false)
            }
          }}
        >
          <Field label={t('auth.newPassword')} hint={t('auth.passwordHint', { n: MIN_PASSWORD })}>
            <input type="password" required autoFocus minLength={MIN_PASSWORD} autoComplete="new-password" value={p1} onChange={(e) => setP1(e.target.value)} />
          </Field>
          <Field label={t('auth.password2')}>
            <input type="password" required minLength={MIN_PASSWORD} autoComplete="new-password" value={p2} onChange={(e) => setP2(e.target.value)} />
          </Field>
          {error && <p className="error">{error}</p>}
          <button className="btn primary block" disabled={busy}>
            {t('auth.savePassword')}
          </button>
          <button type="button" className="btn link" onClick={() => store.signOut()}>
            {t('common.cancel')}
          </button>
        </form>
      </div>
    </div>
  )
}
