import { type ReactNode, useLayoutEffect, useRef, useState } from 'react'
import { cva } from 'class-variance-authority'
import { cn } from '@/lib/cn'

// Unaza kundrejt objektivit (drejtimi A "Qartësi", 05.12.2026): gjurma `surface-2` brenda kartës (`track` mbi faqe) dhe
// mbushja `ember-text` (prushi si vijë, DESIGN.md), `data` (uji) ose `sand` (ditë e lodhur). Mbi 100% mbetet plot; fjalët pranë e thonë. Në mes numri, që
// e jep thirrësi. Vetëm figurë: lexuesi i ekranit dëgjon etiketën e elementit që e mban.

export type RingTone = 'ember' | 'data' | 'sand'

const fill = cva('transition-[stroke-dashoffset] duration-320 ease-out motion-reduce:transition-none', {
  variants: { tone: { ember: 'stroke-ember-text', data: 'stroke-data', sand: 'stroke-sand-text' } },
})

/** Sa i zmadhon telefoni shkronjat: lartësia e një rreshti 100 px. `px` dhe `em` e CSS-së nuk e tregojnë. */
function useTextScale(measure: boolean) {
  const probe = useRef<HTMLSpanElement>(null)
  const [scale, setScale] = useState(1)
  useLayoutEffect(() => {
    const height = probe.current?.offsetHeight
    if (height) setScale(Math.max(1, height / 100))
  }, [measure])
  return [probe, scale] as const
}

export function Ring({
  ratio,
  size: base = 80,
  stroke = 7,
  tone = 'ember',
  ground = 'card',
  className,
  badge,
  inner,
  followText = false,
  children,
}: {
  ratio: number
  size?: number
  stroke?: number
  tone?: RingTone
  ground?: 'card' | 'page'
  className?: string
  /** Shenjë e vogël mbi vijën poshtë unazës (p.sh. "+250 ml" te uji), pa shtuar lartësi. */
  badge?: ReactNode
  /** Dekor brenda rrethit, pas numrit dhe i prerë sipas tij (gota e ujit, V141). */
  inner?: ReactNode
  /** Unaza rritet bashkë me shkronjat e telefonit, që numri dhe shenja të mos përplasen me vijën (V225b). */
  followText?: boolean
  children?: ReactNode
}) {
  const [probe, scale] = useTextScale(followText)
  const size = Math.round(base * scale)
  const radius = (size - stroke) / 2
  const length = 2 * Math.PI * radius
  const shown = Math.max(0, Math.min(Number.isFinite(ratio) ? ratio : 0, 1))
  return (
    <span className={cn('relative inline-flex shrink-0 items-center justify-center', className)} style={{ width: size, height: size }}>
      {followText ? (
        <span ref={probe} aria-hidden className="invisible absolute w-0 overflow-hidden text-[100px] leading-none">
          {'\u00a0'}
        </span>
      ) : null}
      <svg aria-hidden viewBox={`0 0 ${size} ${size}`} className="absolute inset-0 -rotate-90" fill="none" strokeWidth={stroke} strokeLinecap="round">
        <circle cx={size / 2} cy={size / 2} r={radius} className={ground === 'page' ? 'stroke-track' : 'stroke-surface-2'} />
        {shown > 0 ? <circle cx={size / 2} cy={size / 2} r={radius} className={fill({ tone })} strokeDasharray={length} strokeDashoffset={length * (1 - shown)} /> : null}
      </svg>
      {inner ? (
        <span aria-hidden className="absolute overflow-hidden rounded-pill" style={{ inset: stroke }}>
          {inner}
        </span>
      ) : null}
      <span className="relative flex flex-col items-center justify-center text-center">{children}</span>
      {badge ? <span className="absolute -bottom-2 left-1/2 -translate-x-1/2">{badge}</span> : null}
    </span>
  )
}
