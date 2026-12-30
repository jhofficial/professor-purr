import { useCallback, useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { Loader2 } from 'lucide-react'
import { AuthScreen } from './components/AuthScreen.tsx'
import { Dashboard } from './components/Dashboard.tsx'
import { LandingPage } from './components/landing/LandingPage.tsx'
import {
  normalizeRoute,
  resolveRouteForAuth,
  type AppRoute,
} from './lib/routes.ts'
import { supabase } from './lib/supabase.ts'
import {
  applyThemeToDocument,
  readStoredTheme,
  writeStoredTheme,
  type ThemeMode,
} from './lib/theme.ts'

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [checkingSession, setCheckingSession] = useState(true)
  const [theme, setTheme] = useState<ThemeMode>(() => readStoredTheme())
  const [route, setRoute] = useState<AppRoute>(() =>
    typeof window === 'undefined'
      ? '/'
      : normalizeRoute(window.location.pathname),
  )

  useEffect(() => {
    applyThemeToDocument(theme)
  }, [theme])

  const handleToggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next: ThemeMode = prev === 'dark' ? 'light' : 'dark'
      writeStoredTheme(next)
      applyThemeToDocument(next)
      return next
    })
  }, [])

  const navigate = useCallback(
    (nextRoute: AppRoute, options?: { replace?: boolean }) => {
      if (typeof window !== 'undefined' && window.location.pathname !== nextRoute) {
        if (options?.replace) {
          window.history.replaceState(null, '', nextRoute)
        } else {
          window.history.pushState(null, '', nextRoute)
        }
      }
      setRoute(nextRoute)
    },
    [],
  )

  useEffect(() => {
    const onPopState = () => {
      setRoute(normalizeRoute(window.location.pathname))
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  useEffect(() => {
    let active = true

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return
        setSession(data.session)
        setCheckingSession(false)
      })
      .catch(() => {
        if (!active) return
        setCheckingSession(false)
      })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
      setCheckingSession(false)
    })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    if (checkingSession) return
    const target = resolveRouteForAuth(route, Boolean(session))
    if (target !== route || window.location.pathname !== target) {
      window.history.replaceState(null, '', target)
      setRoute(target)
    }
  }, [checkingSession, route, session])

  if (checkingSession) {
    return (
      <main className="min-h-dvh bg-page text-ink-muted flex items-center justify-center gap-2 text-sm font-medium">
        <Loader2 className="h-4 w-4 animate-spin text-sage" />
        Checking session...
      </main>
    )
  }

  if (session) {
    return (
      <Dashboard
        key={session.user.id}
        session={session}
        theme={theme}
        onToggleTheme={handleToggleTheme}
      />
    )
  }

  if (route === '/login') {
    return (
      <AuthScreen
        theme={theme}
        onToggleTheme={handleToggleTheme}
        onBackToHome={() => navigate('/')}
      />
    )
  }

  return (
    <LandingPage
      theme={theme}
      onToggleTheme={handleToggleTheme}
      onNavigateLogin={() => navigate('/login')}
    />
  )
}
