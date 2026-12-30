export const SOUND_MUTED_STORAGE_KEY = 'cat-village:sound-muted'

let sharedAudioContext: AudioContext | null = null

function getAudioContext(): AudioContext | null {
  try {
    if (typeof window === 'undefined') return null
    const win = window as Window & { webkitAudioContext?: typeof AudioContext }
    const AudioCtx = window.AudioContext ?? win.webkitAudioContext
    if (!AudioCtx) return null
    if (!sharedAudioContext || sharedAudioContext.state === 'closed') {
      // iOS 17+: 'playback' session lets the chime play reliably (and through the silent switch).
      if ('audioSession' in navigator) {
        const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession
        if (session) session.type = 'playback'
      }
      sharedAudioContext = new AudioCtx()
    }
    return sharedAudioContext
  } catch {
    return null
  }
}

export function readSoundMuted(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false
    return window.localStorage.getItem(SOUND_MUTED_STORAGE_KEY) === 'true'
  } catch {
    return false
  }
}

export function writeSoundMuted(muted: boolean): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return
    window.localStorage.setItem(SOUND_MUTED_STORAGE_KEY, String(muted))
  } catch {
    // Ignore storage quota or privacy-mode restrictions.
  }
}

export function unlockAudioContext(): void {
  try {
    const ctx = getAudioContext()
    if (ctx && ctx.state !== 'running') {
      void ctx.resume().catch(() => {})
    }
  } catch {
    // Autoplay-restricted browsers must never crash the app.
  }
}

function scheduleBellNote(
  ctx: AudioContext,
  frequencyHz: number,
  startTime: number,
  durationSec: number,
  peakGain: number,
): void {
  const fundamental = ctx.createOscillator()
  const overtone = ctx.createOscillator()
  const gain = ctx.createGain()
  const overtoneGain = ctx.createGain()

  fundamental.type = 'sine'
  fundamental.frequency.setValueAtTime(frequencyHz, startTime)

  overtone.type = 'triangle'
  overtone.frequency.setValueAtTime(frequencyHz * 2, startTime)
  overtoneGain.gain.setValueAtTime(0.18, startTime)

  gain.gain.setValueAtTime(0.0001, startTime)
  gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.015)
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec)

  fundamental.connect(gain)
  overtone.connect(overtoneGain)
  overtoneGain.connect(gain)
  gain.connect(ctx.destination)

  fundamental.start(startTime)
  overtone.start(startTime)
  fundamental.stop(startTime + durationSec + 0.05)
  overtone.stop(startTime + durationSec + 0.05)
}

export function playCompletionChime(muted?: boolean): boolean {
  try {
    if (muted ?? readSoundMuted()) return false
    const ctx = getAudioContext()
    if (!ctx) return false
    // iOS reports a non-standard 'interrupted' state after locks/calls; resume anything not running.
    if (ctx.state !== 'running') {
      void ctx.resume().catch(() => {})
    }
    const now = ctx.currentTime
    // Soft two-note bell chime (C5 -> G5)
    scheduleBellNote(ctx, 523.25, now, 0.95, 0.14)
    scheduleBellNote(ctx, 783.99, now + 0.18, 1.15, 0.12)
    return true
  } catch {
    return false
  }
}
