import { Capacitor } from '@capacitor/core'
import { Haptics, ImpactStyle } from '@capacitor/haptics'

// Tingulli dhe dridhja e intervaleve (V235). Tingulli është një ton i shkurtër nga Web Audio, pa skedarë; nuk e merr
// fokusin e zërit, ndaj muzika e telefonit vazhdon. Pa Web Audio ose pa leje, ekrani e tregon gjithsesi.

let context: AudioContext | null = null

/** Thirret nga një prekje ("Nis", "Vazhdo"), që shfletuesi ta lejojë zërin. */
export function unlockSound() {
  if (typeof AudioContext === 'undefined') return
  context ??= new AudioContext()
  if (context.state === 'suspended') void context.resume().catch(() => undefined)
}

function tone(hz: number, seconds: number) {
  unlockSound()
  if (!context) return
  const oscillator = context.createOscillator()
  const gain = context.createGain()
  const start = context.currentTime
  oscillator.frequency.value = hz
  gain.gain.setValueAtTime(0.0001, start)
  gain.gain.exponentialRampToValueAtTime(0.5, start + 0.01)
  gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds)
  oscillator.connect(gain).connect(context.destination)
  oscillator.start(start)
  oscillator.stop(start + seconds)
}

/** 'count': 3, 2, 1. 'go': nis puna. 'change': çdo ndërrim tjetër. 'done': fundi. */
export type IntervalSignal = 'count' | 'go' | 'change' | 'done'

const TONES: Record<IntervalSignal, { hz: number; seconds: number; vibrate: number }> = {
  count: { hz: 660, seconds: 0.12, vibrate: 0 },
  go: { hz: 1320, seconds: 0.5, vibrate: 600 },
  change: { hz: 440, seconds: 0.5, vibrate: 400 },
  done: { hz: 880, seconds: 0.9, vibrate: 900 },
}

export function intervalSignal(signal: IntervalSignal, sound: boolean) {
  const { hz, seconds, vibrate } = TONES[signal]
  if (sound) tone(hz, seconds)
  if (!Capacitor.isNativePlatform()) return
  void (vibrate ? Haptics.vibrate({ duration: vibrate }) : Haptics.impact({ style: ImpactStyle.Light })).catch(() => undefined)
}
