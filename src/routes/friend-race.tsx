import { useLayoutEffect, useRef } from 'react'
import { Avatar } from '@/components/ui/avatar'
import { raceValue } from '@/friends/race'

// Gara e javës (V238): korsia e secilit. Rrethi niset nga vendi ku u pa herën e fundit në këtë telefon dhe ecën 320 ms;
// me lëvizje të reduktuar vetëm zbehet 120 ms.

const reducedMotion = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Vendi i rrethit 32 px brenda korsisë: nga skaji majtas te skaji djathtas. */
const place = (value: number) => `calc((100% - 2rem) * ${value})`

interface LaneProps {
  name: string
  avatar: string | null
  me: boolean
  count: number
  target: number
  /** Undefined derisa të dihet nga ku niset. */
  from: number | undefined
}

export function RaceLane({ name, avatar, me, count, target, from }: LaneProps) {
  return (
    <span aria-hidden className="relative block h-8 w-full">
      <span className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-pill bg-surface-2" />
      <span className="absolute top-1 right-0 h-6 w-0.5 rounded-pill bg-muted-foreground" />
      {from === undefined ? null : <Runner name={name} avatar={avatar} me={me} count={count} target={target} from={from} />}
    </span>
  )
}

function Runner({ name, avatar, me, count, target, from }: LaneProps & { from: number }) {
  const ref = useRef<HTMLSpanElement>(null)
  const shown = useRef(from)
  useLayoutEffect(() => {
    const before = shown.current
    shown.current = count
    const element = ref.current
    if (count <= before || !element || typeof element.animate !== 'function') return
    if (reducedMotion()) element.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 120, easing: 'linear' })
    else element.animate([{ left: place(raceValue(before, target)) }, { left: place(raceValue(count, target)) }], { duration: 320, easing: 'ease-out' })
  }, [count, target])
  return (
    <span ref={ref} data-runner={raceValue(count, target)} className="absolute top-0 flex size-8 rounded-pill ring-2 ring-surface" style={{ left: place(raceValue(count, target)) }}>
      <Avatar name={name} src={avatar} tone={me ? 'strong' : 'neutral'} className="size-8 text-xs" />
    </span>
  )
}
