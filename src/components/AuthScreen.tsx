import { useRef, useState, type FormEvent } from 'react'
import { Turnstile, type TurnstileInstance } from '@marsidev/react-turnstile'
import { ArrowLeft, Loader2, LogIn, User, UserPlus } from 'lucide-react'
import { CatSprite } from './PixelSprites.tsx'
import { ThemeToggle } from './ThemeToggle.tsx'
import { validateUsername } from '../lib/focusSession.ts'
import { supabase } from '../lib/supabase.ts'
import type { ThemeMode } from '../lib/theme.ts'

const TURNSTILE_SITE_KEY =
  (import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined)?.trim() ?? ''

type AuthMode = 'sign_in' | 'sign_up'

interface AuthScreenProps {
  theme?: ThemeMode
  onToggleTheme?: () => void
  onBackToHome?: () => void
}

export function AuthScreen({
  theme = 'light',
  onToggleTheme,
  onBackToHome,
}: AuthScreenProps = {}) {
  const [mode, setMode] = useState<AuthMode>('sign_in')
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [captchaToken, setCaptchaToken] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [guestLoading, setGuestLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const turnstileRef = useRef<TurnstileInstance | null>(null)

  const busy = loading || guestLoading
  const authDisabled = busy || !captchaToken

  function resetTurnstile() {
    turnstileRef.current?.reset()
    setCaptchaToken(null)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setMessage(null)

    if (!email.trim() || !password) {
      setError('Please enter both your email and password.')
      return
    }

    if (!captchaToken) {
      setError('Please complete verification above to continue.')
      return
    }

    let cleanUsername: string | null = null
    if (mode === 'sign_up' && username.trim().length > 0) {
      const validated = validateUsername(username)
      if (!validated.ok) {
        setError(validated.error)
        return
      }
      cleanUsername = validated.value
    }

    setLoading(true)
    try {
      if (mode === 'sign_in') {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
          options: { captchaToken },
        })
        if (signInError) throw signInError
      } else {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: cleanUsername
            ? { captchaToken, data: { username: cleanUsername } }
            : { captchaToken },
        })
        if (signUpError) throw signUpError
        if (data.session && cleanUsername) {
          try {
            await supabase.rpc('update_username', { p_username: cleanUsername })
          } catch {
            // Signup metadata trigger already persists the username; ignore fallback failure.
          }
        }
        if (!data.session) {
          setMessage('Account created. Check your email to confirm your address before signing in.')
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed. Please try again.')
    } finally {
      resetTurnstile()
      setLoading(false)
    }
  }

  async function handleGuestSignIn() {
    setError(null)
    setMessage(null)

    if (!captchaToken) {
      setError('Please complete verification above to continue.')
      return
    }

    setGuestLoading(true)
    try {
      const { error: guestError } = await supabase.auth.signInAnonymously({
        options: { captchaToken },
      })
      if (guestError) throw guestError
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Guest sign-in failed. Please try again.')
    } finally {
      resetTurnstile()
      setGuestLoading(false)
    }
  }

  function switchMode(nextMode: AuthMode) {
    setMode(nextMode)
    setError(null)
    setMessage(null)
  }

  return (
    <main className="min-h-dvh bg-page text-ink flex items-center justify-center p-4 px-[max(1rem,env(safe-area-inset-left))] pb-[max(1rem,env(safe-area-inset-bottom))]">
      <section className="w-full max-w-sm rounded-2xl border-2 border-border-ink bg-card p-6 shadow-[4px_4px_0px_var(--shadow-ink)] space-y-5">
        {(onBackToHome || onToggleTheme) && (
          <div className="flex items-center justify-between gap-2 -mt-1">
            {onBackToHome ? (
              <button
                type="button"
                onClick={onBackToHome}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 min-h-11 sm:min-h-8 text-xs font-bold text-ink-muted hover:text-ink hover:bg-hover transition cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to home
              </button>
            ) : (
              <span />
            )}
            {onToggleTheme && (
              <ThemeToggle theme={theme} onToggle={onToggleTheme} />
            )}
          </div>
        )}

        <div className="flex flex-col items-center gap-2 text-center">
          <div
            className="rounded-xl border-2 border-border-ink p-2 shadow-[2px_2px_0px_var(--shadow-ink)]"
            style={{ backgroundColor: 'var(--plot-starter-hut)' }}
          >
            <CatSprite className="h-12 w-12" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">
            Professor Purr
          </h1>
          <p className="text-xs font-medium text-ink-muted">
            Focus timer &amp; 6-plot cat village
          </p>
        </div>

        <div className="grid grid-cols-2 gap-1.5 rounded-xl border-2 border-border-ink bg-inset p-1">
          <button
            type="button"
            disabled={busy}
            onClick={() => switchMode('sign_in')}
            className={`min-h-11 rounded-lg py-1.5 text-sm font-bold transition cursor-pointer disabled:cursor-not-allowed ${
              mode === 'sign_in'
                ? 'bg-card text-ink border-2 border-border-ink shadow-[2px_2px_0px_var(--shadow-ink)]'
                : 'text-ink-muted border-2 border-transparent hover:text-ink'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => switchMode('sign_up')}
            className={`min-h-11 rounded-lg py-1.5 text-sm font-bold transition cursor-pointer disabled:cursor-not-allowed ${
              mode === 'sign_up'
                ? 'bg-card text-ink border-2 border-border-ink shadow-[2px_2px_0px_var(--shadow-ink)]'
                : 'text-ink-muted border-2 border-transparent hover:text-ink'
            }`}
          >
            Sign Up
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'sign_up' && (
            <div className="space-y-1.5">
              <label htmlFor="auth-username" className="block text-xs font-bold text-ink">
                Username (optional)
              </label>
              <input
                id="auth-username"
                type="text"
                autoComplete="username"
                maxLength={20}
                disabled={busy}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="2–20 characters"
                className="w-full rounded-lg border-2 border-border-ink bg-inset px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:bg-card disabled:opacity-50"
              />
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="auth-email" className="block text-xs font-bold text-ink">
              Email
            </label>
            <input
              id="auth-email"
              type="email"
              autoComplete="email"
              required
              disabled={busy}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-lg border-2 border-border-ink bg-inset px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:bg-card disabled:opacity-50"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="auth-password"
              className="block text-xs font-bold text-ink"
            >
              Password
            </label>
            <input
              id="auth-password"
              type="password"
              autoComplete={mode === 'sign_in' ? 'current-password' : 'new-password'}
              required
              minLength={6}
              disabled={busy}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-lg border-2 border-border-ink bg-inset px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:bg-card disabled:opacity-50"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-lg border-2 border-terra bg-terra-soft px-3 py-2 text-xs font-medium text-terra-ink"
            >
              {error}
            </div>
          )}

          {message && (
            <div
              role="status"
              className="rounded-lg border-2 border-sage bg-sage-soft px-3 py-2 text-xs font-medium text-sage-ink"
            >
              {message}
            </div>
          )}

          {TURNSTILE_SITE_KEY ? (
            <div className="space-y-1.5">
              <div className="flex justify-center">
                <Turnstile
                  ref={turnstileRef}
                  siteKey={TURNSTILE_SITE_KEY}
                  options={{ theme }}
                  onSuccess={(token) => setCaptchaToken(token)}
                  onExpire={() => setCaptchaToken(null)}
                  onError={() => setCaptchaToken(null)}
                />
              </div>
              {!captchaToken && (
                <p className="text-center text-xs font-medium text-ink-muted">
                  Complete verification above to continue
                </p>
              )}
            </div>
          ) : (
            <div
              role="alert"
              className="rounded-lg border-2 border-terra bg-terra-soft px-3 py-2 text-xs font-medium text-terra-ink"
            >
              Verification is not configured (<code>VITE_TURNSTILE_SITE_KEY</code> is missing). Sign-in is disabled until configured.
            </div>
          )}

          <button
            type="submit"
            disabled={authDisabled}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg border-2 border-border-ink bg-sage text-on-accent py-2.5 px-4 text-sm font-bold shadow-[3px_3px_0px_var(--shadow-ink)] hover:bg-sage-hover active:translate-y-0.5 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                {mode === 'sign_in' ? 'Signing in...' : 'Creating account...'}
              </>
            ) : mode === 'sign_in' ? (
              <>
                <LogIn className="h-4 w-4" />
                Sign In
              </>
            ) : (
              <>
                <UserPlus className="h-4 w-4" />
                Create Account
              </>
            )}
          </button>
        </form>

        <div className="space-y-3 pt-1">
          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-ink-subtle">
            <span className="h-px flex-1 bg-border-divider" />
            <span>or</span>
            <span className="h-px flex-1 bg-border-divider" />
          </div>

          <button
            type="button"
            disabled={authDisabled}
            onClick={() => void handleGuestSignIn()}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg border-2 border-border-ink bg-inset text-ink py-2.5 px-4 text-sm font-bold shadow-[2px_2px_0px_var(--shadow-ink)] hover:bg-hover active:translate-y-0.5 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {guestLoading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Entering as Guest...
              </>
            ) : (
              <>
                <User className="h-4 w-4" />
                Continue as Guest (No Email)
              </>
            )}
          </button>
        </div>
      </section>
    </main>
  )
}
