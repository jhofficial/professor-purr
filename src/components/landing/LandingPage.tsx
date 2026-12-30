import { useCallback, useEffect, useRef, useState } from 'react'
import { Turnstile, type TurnstileInstance } from '@marsidev/react-turnstile'
import { GuideModal } from '../GuideModal.tsx'
import { supabase } from '../../lib/supabase.ts'
import type { ThemeMode } from '../../lib/theme.ts'
import { ComingSoonSection } from './ComingSoonSection.tsx'
import { FooterCta } from './FooterCta.tsx'
import { HeroSection } from './HeroSection.tsx'
import { HowItWorksSection } from './HowItWorksSection.tsx'
import { LandingHeader } from './LandingHeader.tsx'

const TURNSTILE_SITE_KEY =
  (import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined)?.trim() ?? ''

const VERIFICATION_TIMEOUT_MS = 12_000

interface LandingPageProps {
  theme: ThemeMode
  onToggleTheme: () => void
  onNavigateLogin: () => void
}

export function LandingPage({
  theme,
  onToggleTheme,
  onNavigateLogin,
}: LandingPageProps) {
  const [captchaToken, setCaptchaToken] = useState<string | null>(null)
  const [pendingGuestStart, setPendingGuestStart] = useState(false)
  const [needsInteraction, setNeedsInteraction] = useState(false)
  const [guestLoading, setGuestLoading] = useState(false)
  const [guestError, setGuestError] = useState<string | null>(null)
  const [showGuideModal, setShowGuideModal] = useState(false)

  const turnstileRef = useRef<TurnstileInstance | null>(null)
  const turnstileContainerRef = useRef<HTMLDivElement | null>(null)
  const pendingGuestStartRef = useRef(false)
  const launchingRef = useRef(false)

  pendingGuestStartRef.current = pendingGuestStart

  const resetTurnstile = useCallback(() => {
    turnstileRef.current?.reset()
    setCaptchaToken(null)
  }, [])

  const launchGuestWithToken = useCallback(
    async (token?: string) => {
      if (launchingRef.current) return
      launchingRef.current = true
      setGuestLoading(true)
      setGuestError(null)
      setPendingGuestStart(false)
      try {
        const { error } = await supabase.auth.signInAnonymously(
          token ? { options: { captchaToken: token } } : undefined,
        )
        if (error) throw error
      } catch (err) {
        resetTurnstile()
        setNeedsInteraction(false)
        setGuestError(
          err instanceof Error
            ? err.message
            : 'Could not start Guest mode right now. Please try again or log in.',
        )
        setGuestLoading(false)
      } finally {
        launchingRef.current = false
      }
    },
    [resetTurnstile],
  )

  const handleStartGuest = useCallback(() => {
    if (guestLoading || launchingRef.current) return
    setGuestError(null)

    if (!TURNSTILE_SITE_KEY) {
      void launchGuestWithToken()
      return
    }

    if (captchaToken) {
      void launchGuestWithToken(captchaToken)
      return
    }

    setPendingGuestStart(true)
    setGuestLoading(true)
    if (needsInteraction) {
      turnstileContainerRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      })
    }
  }, [captchaToken, guestLoading, launchGuestWithToken, needsInteraction])

  // Auto-launch Guest mode the moment Turnstile provides a token after the user clicked Start.
  useEffect(() => {
    if (pendingGuestStart && captchaToken) {
      void launchGuestWithToken(captchaToken)
    }
  }, [captchaToken, launchGuestWithToken, pendingGuestStart])

  // Safety timeout if Turnstile fails silently without asking for interaction.
  useEffect(() => {
    if (!pendingGuestStart || captchaToken || needsInteraction) return
    const timer = window.setTimeout(() => {
      setPendingGuestStart(false)
      setGuestLoading(false)
      setGuestError(
        'Verification took too long. Please try again or use Log in.',
      )
    }, VERIFICATION_TIMEOUT_MS)
    return () => window.clearTimeout(timer)
  }, [captchaToken, needsInteraction, pendingGuestStart])

  return (
    <div className="min-h-dvh bg-page text-ink p-4 px-[max(1rem,env(safe-area-inset-left))] pb-[max(2rem,env(safe-area-inset-bottom))] md:p-6 md:px-[max(2rem,env(safe-area-inset-left))]">
      <div className="space-y-12 sm:space-y-16">
        <LandingHeader
          theme={theme}
          onToggleTheme={onToggleTheme}
          onLoginClick={onNavigateLogin}
          onStartGuest={handleStartGuest}
          guestLoading={guestLoading}
        />

        <main className="w-full max-w-5xl mx-auto space-y-14 sm:space-y-20">
          <HeroSection
            onStartGuest={handleStartGuest}
            onLoginClick={onNavigateLogin}
            guestLoading={guestLoading}
            guestError={guestError}
            needsInteraction={needsInteraction}
            turnstileContainerRef={turnstileContainerRef}
            turnstileSlot={
              TURNSTILE_SITE_KEY ? (
                <Turnstile
                  ref={turnstileRef}
                  siteKey={TURNSTILE_SITE_KEY}
                  options={{ theme, appearance: 'interaction-only' }}
                  onSuccess={(token) => {
                    setCaptchaToken(token)
                    setNeedsInteraction(false)
                  }}
                  onExpire={() => {
                    setCaptchaToken(null)
                  }}
                  onError={() => {
                    setCaptchaToken(null)
                    if (pendingGuestStartRef.current) {
                      setPendingGuestStart(false)
                      setGuestLoading(false)
                      setGuestError(
                        'Verification could not finish. Please try again or use Log in.',
                      )
                    }
                  }}
                  onTimeout={() => {
                    setCaptchaToken(null)
                    if (pendingGuestStartRef.current) {
                      setPendingGuestStart(false)
                      setGuestLoading(false)
                      setGuestError(
                        'Verification timed out. Please try again or use Log in.',
                      )
                    }
                  }}
                  onBeforeInteractive={() => {
                    setNeedsInteraction(true)
                    if (pendingGuestStartRef.current) {
                      turnstileContainerRef.current?.scrollIntoView({
                        behavior: 'smooth',
                        block: 'center',
                      })
                    }
                  }}
                  onAfterInteractive={() => {
                    setNeedsInteraction(false)
                  }}
                />
              ) : null
            }
          />

          <HowItWorksSection />

          <ComingSoonSection />

          <FooterCta
            onStartGuest={handleStartGuest}
            onLoginClick={onNavigateLogin}
            onOpenGuide={() => setShowGuideModal(true)}
            guestLoading={guestLoading}
          />
        </main>
      </div>

      {showGuideModal && (
        <GuideModal onClose={() => setShowGuideModal(false)} />
      )}
    </div>
  )
}
