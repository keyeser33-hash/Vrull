import { useEffect, useRef, useState } from 'react'
import { useKeepAwake } from '@/lib/keep-awake'
import { type Hold, holdAt, holdKey, holds, type HoldView, keepHold, stopHold } from '@/program/hold-clock'
import { stretchPulse } from './session-motion'

// Lidhja e ekranit me kronometrin e setit (V211): ora, ruajtja në telefon, ekrani i ndezur dhe dridhja te synimi.

const TICK_MS = 200

export interface HoldTimer {
  /** Null: gati, pa kronometër. */
  view: HoldView | null
  goal: number | null
  start: (goal: number) => void
  stop: () => void
  /** Sekondat e ndryshuara pas "Ndal". */
  edit: (seconds: number) => void
  reset: () => void
}

export function useHold(sessionId: string, slotId: string, setNumber: number, exerciseId: string): HoldTimer {
  const key = holdKey(slotId, setNumber, exerciseId)
  const [stored, setStored] = useState(() => holds.read(sessionId))
  const [now, setNow] = useState(() => Date.now())
  const hold = stored?.key === key ? stored : null
  const view = hold ? holdAt(hold, now) : null
  const running = view?.phase === 'settle' || view?.phase === 'hold'

  // Ushtrimi i slotit ose numri i setit ndërroi: kronometri i mëparshëm s'vlen më.
  useEffect(() => {
    const current = holds.read(sessionId)
    if (current && current.slotId === slotId && current.key !== key) holds.clear(sessionId)
  }, [sessionId, slotId, key])

  const put = (next: Hold | null) => {
    setStored(next)
    setNow(Date.now())
    if (next) holds.write(sessionId, next)
    else holds.clear(sessionId)
  }

  useKeepAwake(running)
  useEffect(() => {
    if (!running) return
    const id = window.setInterval(() => {
      const time = Date.now()
      const current = holds.read(sessionId)
      const kept = current?.key === key ? keepHold(current, time) : current
      if (kept && kept !== current) {
        holds.write(sessionId, kept)
        setStored(kept)
      }
      setNow(time)
    }, TICK_MS)
    return () => window.clearInterval(id)
  }, [running, sessionId, key])

  // Dridhja kur arrihet synimi para syve; jo kur hyhet te një mbajtje që e kishte kaluar.
  const held = view?.phase === 'hold' ? view.held : null
  const before = useRef(held)
  useEffect(() => {
    if (hold && held !== null && before.current !== null && before.current < hold.goal && held >= hold.goal) void stretchPulse()
    before.current = held
  }, [hold, held])

  return {
    view,
    goal: hold?.goal ?? null,
    start: (goal) => put({ key, slotId, startedAt: Date.now(), goal, stopped: null }),
    stop: () => hold && put(stopHold(hold, Date.now())),
    edit: (seconds) => hold && view?.phase === 'stopped' && put({ ...hold, stopped: seconds }),
    reset: () => put(null),
  }
}
