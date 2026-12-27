import { useEffect, useState } from 'react'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import type { Macros } from '@/nutrition/targets'
import { plateShares } from '@/nutrition/plate'

// Pjata e vaktit (V237a): sa e zënë proteina, karbohidratet dhe yndyra nga kaloritë, me gramët pranë. Lexohet pa ngjyrë:
// tri tone bojë dhe gri të ndara me vijë, në të njëjtën radhë si rreshtat pranë (nga ora 12 sipas akrepave), dhe vlerat
// janë tekst. Pjesët mbushen kur hapet fleta dhe kur ndryshon vakti (320 ms); me lëvizje të reduktuar vetëm ndryshojnë.

const PARTS = [
  { key: 'protein', label: 'food.protein', stroke: 'stroke-foreground', dot: 'bg-foreground' },
  { key: 'carbs', label: 'food.carbs', stroke: 'stroke-muted-foreground', dot: 'bg-muted-foreground' },
  { key: 'fat', label: 'food.fat', stroke: 'stroke-subtle', dot: 'bg-subtle' },
] as const

/** Rrethi me vijë sa dyfishi i rrezes është disk i plotë; `stroke-dasharray` e pret në pjesë. */
const RADIUS = 25
const LENGTH = 2 * Math.PI * RADIUS
const moving = 'transition-[stroke-dasharray,stroke-dashoffset,transform] duration-[320ms] ease-out'

export function Plate({ macros }: { macros: Macros }) {
  const { t, fmt } = useI18n()
  const [filled, setFilled] = useState(false)
  useEffect(() => {
    // Pas vizatimit të parë, që mbushja nga zeroja të shihet.
    const frame = requestAnimationFrame(() => requestAnimationFrame(() => setFilled(true)))
    return () => cancelAnimationFrame(frame)
  }, [])
  const shares = plateShares(macros)
  if (!shares) return null
  const grams = { protein: macros.proteinG, carbs: macros.carbsG, fat: macros.fatG }
  const slices = PARTS.map((part, index) => {
    const before = PARTS.slice(0, index).reduce((sum, entry) => sum + shares[entry.key], 0)
    return { ...part, share: filled ? shares[part.key] / 100 : 0, start: filled ? before / 100 : 0 }
  })
  return (
    <section aria-label={t('plate.title')} className="flex shrink-0 items-center gap-4">
      <svg aria-hidden viewBox="0 0 120 120" className="size-24 shrink-0">
        <circle cx="60" cy="60" r="58" fill="none" strokeWidth="2" className="stroke-subtle" />
        <g transform="rotate(-90 60 60)">
          {slices.map((slice) => (
            <circle
              key={slice.key}
              data-part={slice.key}
              cx="60"
              cy="60"
              r={RADIUS}
              fill="none"
              strokeWidth={RADIUS * 2}
              strokeDasharray={`${slice.share * LENGTH} ${LENGTH}`}
              strokeDashoffset={-slice.start * LENGTH}
              className={cn(slice.stroke, moving)}
            />
          ))}
        </g>
        {slices.map((slice) =>
          shares[slice.key] > 0 && shares[slice.key] < 100 ? (
            <line key={slice.key} x1="60" y1="60" x2="60" y2="9" strokeWidth="2.5" className={cn('stroke-surface', moving)} style={{ transform: `rotate(${slice.start * 360}deg)`, transformOrigin: '60px 60px' }} />
          ) : null,
        )}
      </svg>
      <ul className="m-0 flex min-w-0 flex-1 list-none flex-col gap-1.5 p-0 text-sm leading-5 tabular-nums">
        {PARTS.map((part) => (
          <li key={part.key} className="flex items-center gap-2">
            <span aria-hidden className={cn('size-2.5 shrink-0 rounded-pill', part.dot)} />
            <span className="min-w-0 flex-1 truncate">{t(part.label)}</span>
            <span className="shrink-0 font-semibold whitespace-nowrap">{t('plate.line', { grams: fmt.number(Math.round(grams[part.key])), percent: shares[part.key] })}</span>
          </li>
        ))}
        {shares.other > 0 ? (
          // Alkooli dhe çdo gjë tjetër pa makro (V260c): pjesa bosh e rrethit, pa gramë.
          <li className="flex items-center gap-2">
            <span aria-hidden className="size-2.5 shrink-0 rounded-pill border border-subtle" />
            <span className="min-w-0 flex-1">{t('plate.other')}</span>
            <span className="shrink-0 font-semibold whitespace-nowrap">{t('plate.percent', { percent: shares.other })}</span>
          </li>
        ) : null}
      </ul>
    </section>
  )
}
