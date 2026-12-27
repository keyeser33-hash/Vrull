import { useEffect, useRef, useState } from 'react'
import { store, useLocalQuery } from '@/data/app-data'
import { beep } from '@/lib/beep'
import { useKeepAwake } from '@/lib/keep-awake'
import type { Tempo } from '@/program/motion'
import { clampTempo, liftsFirst, retime, rhythmAt, rhythms, type RhythmView, startRhythm, type StoredRhythm } from '@/program/rhythm'
import { recordPulse, savePulse } from './session-motion'

// Lidhja e ekranit me ritmin e setit (V228): ora, ruajtja, tempo e ushtrimit, dridhja, tingulli dhe ekrani i ndezur.

const TICK_MS = 100
const SOUND_KEY = 'rhythm:sound'
const tempoKey = (exerciseId: string) => `tempo:${exerciseId}`

export interface RhythmTimer {
  /** Null: ritmi s'është hapur për këtë set. */
  view: RhythmView | null
  tempo: Tempo
  sound: boolean
  start: () => void
  /** Ndal dhe kthen përsëritjet e plota. */
  stop: () => number
  setTempo: (tempo: Tempo) => void
  setSound: (on: boolean) => void
}

async function preferences(exerciseId: string): Promise<{ tempo: Tempo | null; sound: boolean }> {
  const [tempo, sound] = await Promise.all([store.readDevice(tempoKey(exerciseId)), store.readDevice(SOUND_KEY)])
  const saved = tempo as Partial<Tempo> | undefined
  return { tempo: typeof saved?.downS === 'number' && typeof saved.upS === 'number' ? clampTempo(saved as Tempo) : null, sound: sound === true }
}

export function useRhythm(at: {
  sessionId: string
  /** Seti (`holdKey`). */
  key: string
  exerciseId: string
  name: string
  /** Tempo e udhëzuesit, ose parazgjedhja. */
  guideTempo: Tempo
  /** Kufiri i sipërm i intervalit: dridhja më e fortë; null pa të. */
  lastRep: number | null
}): RhythmTimer {
  const { sessionId, key, exerciseId, lastRep } = at
  const [stored, setStored] = useState<StoredRhythm | null>(() => rhythms.read(sessionId, key, Date.now()))
  const [now, setNow] = useState(() => Date.now())
  const [chosen, setChosen] = useState<{ tempo?: Tempo; sound?: boolean }>({})
  const saved = useLocalQuery(() => preferences(exerciseId), [exerciseId])
  const tempo = chosen.tempo ?? saved?.tempo ?? clampTempo(at.guideTempo)
  const sound = chosen.sound ?? saved?.sound ?? false
  const current = stored?.key === key ? stored : null
  const view = current ? rhythmAt(current, now) : null
  const running = view !== null
  // Numërimi mbaroi vetë (ekrani lirohet, numri nuk shkon te stepper-i): harrohet edhe te telefoni.
  const over = current !== null && view === null
  useEffect(() => {
    if (over) rhythms.clear(sessionId)
  }, [over, sessionId])

  useKeepAwake(running)
  useEffect(() => {
    if (!running) return
    const id = window.setInterval(() => setNow(Date.now()), TICK_MS)
    return () => window.clearInterval(id)
  }, [running])

  // Dridhja te çdo kthesë që kalon para syve (jo pas një kthimi te ekrani), më e fortë te përsëritja e fundit.
  const turn = view?.turn ?? null
  const reps = view?.reps ?? 0
  const before = useRef(turn)
  useEffect(() => {
    const previous = before.current
    before.current = turn
    if (turn === null || previous === null || turn !== previous + 1) return
    const last = lastRep !== null && reps === lastRep && turn % 2 === 1
    void (last ? recordPulse() : savePulse())
    if (sound) beep(last)
  }, [turn, reps, lastRep, sound])

  const put = (next: StoredRhythm | null) => {
    setStored(next)
    setNow(Date.now())
    if (next) rhythms.write(sessionId, next)
    else rhythms.clear(sessionId)
  }

  return {
    view,
    tempo,
    sound,
    start: () => {
      if (sound) beep()
      put({ key, ...startRhythm(tempo, liftsFirst(at.name), Date.now(), lastRep) })
    },
    stop: () => {
      const count = current ? (rhythmAt(current, Date.now())?.reps ?? 0) : 0
      put(null)
      return count
    },
    setTempo: (next) => {
      const value = clampTempo(next)
      setChosen((state) => ({ ...state, tempo: value }))
      void store.writeDevice(tempoKey(exerciseId), value)
      if (current) put({ key, ...retime(current, value, Date.now()) })
    },
    setSound: (on) => {
      setChosen((state) => ({ ...state, sound: on }))
      void store.writeDevice(SOUND_KEY, on)
      if (on) beep()
    },
  }
}
