import type { ReactNode } from 'react'
import { cva } from 'class-variance-authority'
import { cn } from '@/lib/cn'

// Unaza kundrejt objektivit (drejtimi A "Qartësi", 05.12.2026): gjurma `surface-2` brenda kartës (`track` mbi faqe) dhe
// mbushja `ember-text` (prushi si vijë, DESIGN.md), `data` (uji) ose `sand` (ditë e lodhur). Mbi 100% mbetet plot; fjalët pranë e thonë. Në mes numri, që
// e jep thirrësi. Vetëm figurë: lexuesi i ekranit dëgjon etiketën e elementit që e mban.

export type RingTone = 'ember' | 'data' | 'sand'

const fill = cva('transition-[stroke-dashoffset] duration-320 ease-out motion-reduce:transition-none', {
  variants: { tone: { ember: 'stroke-ember-text', data: 'stroke-data', sand: 'stroke-sand-text' } },
})

export function Ring({
  ratio,
  size = 80,
  stroke = 7,
  tone = 'ember',
  ground = 'card',
  className,
  badge,
  inner,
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
  children?: ReactNode
}) {
  const radius = (size - stroke) / 2
  const length = 2 * Math.PI * radius
  const shown = Math.max(0, Math.min(Number.isFinite(ratio) ? ratio : 0, 1))
  return (
    <span className={cn('relative inline-flex shrink-0 items-center justify-center', className)} style={{ width: size, height: size }}>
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
