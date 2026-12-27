import { useEffect, useRef } from 'react'
import { type T } from '@/i18n'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import type { DayDots, DotState } from '@/today/week-dots'

// Java kalendarike te Sot: shtatë rrathë 34 px. Ditët e stërvitjes së bërë në prush, sot me unazë
// 2 px `ember-text`, pushimet `mark`. Ditët e humbura (V38) kanë unazë të ndërprerë dhe sjellin legjendën poshtë javës. Çdo rreth e thotë ditën dhe gjendjen me fjalë ("E hënë 2,
// e bërë"); prekja e një dite të bërë hap seancën e saj. Në ditë të lodhura rrathët e bërë mbeten
// prush: historia nuk ndryshon ngjyrë. Java e plotë (`celebrate`, V141): rrathët e bërë mbushen një pas
// një nga e hëna, 320 ms me `ease-vrull` dhe 70 ms mes tyre, një herë; me lëvizje të reduktuar vetëm
// zbehen bashkë 120 ms. Kush e thërret vendos kur (një herë në javë, jo në ditë të lodhur).

const VRULL = 'cubic-bezier(0.34, 1.56, 0.64, 1)'
const reducedMotion = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

export type WeekDayState = 'done' | 'skipped' | 'rest' | 'planned' | 'missed'

export interface WeekDay {
  key: string
  /** Shkronja sipër rrethit ("H", "Sh"). */
  letter: string
  /** Dita me datën, si në mes të fjalisë ("e hënë 2" / "Monday 2"); fillon me shkronjë të madhe vetë. */
  name: string
  day: number
  state: WeekDayState
  today?: boolean
  /** Tri pikat nën datë (V57): stërvitja, ushqimi, uji; null pa pika (dita që vjen). */
  dots?: DayDots | null
  onSelect?: () => void
}

function spoken(t: T, day: WeekDay) {
  const name = day.today ? t('ui.week.today', { day: day.name }) : day.name
  const text =
    day.state === 'done'
      ? t('ui.week.done', { day: name })
      : day.state === 'rest'
        ? t('ui.week.rest', { day: name })
        : day.state === 'skipped'
          ? t('sot.week.skipped', { day: name })
          : day.state === 'missed'
          ? t('ui.week.missed', { day: name })
          : t(day.today ? 'ui.week.next' : 'ui.week.planned', { day: name })
  const dots = day.dots
    ? (['training', 'food', 'water'] as const)
        .filter((kind) => day.dots![kind] !== null)
        .map((kind) => t(`sot.dot.${kind}.${day.dots![kind]}` as 'sot.dot.food.on'))
        .join(', ')
    : ''
  const full = dots ? `${text}. ${dots}` : text
  return full.charAt(0).toLocaleUpperCase() + full.slice(1)
}

/** Tri pikat 6 px: e mbushur = arritur, kufi 1 px = jo (ende), vend bosh = nuk vlen për atë ditë. */
function Dots({ dots }: { dots: DayDots }) {
  const dot = (state: DotState, key: string) => <span key={key} className={cn('box-border size-1.5 rounded-pill', state === 'on' && 'bg-foreground', state === 'off' && 'border border-subtle')} />
  return (
    <span aria-hidden className="flex h-1.5 gap-[3px]">
      {dot(dots.training, 'training')}
      {dot(dots.food, 'food')}
      {dot(dots.water, 'water')}
    </span>
  )
}

export function WeekStrip({ days, celebrate = false, className }: { days: WeekDay[]; celebrate?: boolean; className?: string }) {
  const { t } = useI18n()
  const list = useRef<HTMLOListElement>(null)
  useEffect(() => {
    if (!celebrate || !list.current) return
    const reduced = reducedMotion()
    list.current.querySelectorAll<HTMLElement>('[data-fill]').forEach((ring, index) => {
      if (typeof ring.animate !== 'function') return
      if (reduced) ring.animate([{ opacity: 0.2 }, { opacity: 1 }], { duration: 120, easing: 'linear' })
      else ring.animate([{ transform: 'scale(0.4)', opacity: 0.2 }, { transform: 'scale(1)', opacity: 1 }], { duration: 320, delay: index * 70, easing: VRULL, fill: 'backwards' })
    })
  }, [celebrate])
  // Me pikat nën datë rreshti është 64 px (bordi "Sot"); pa to 56 px.
  const rowHeight = days.some((day) => day.dots) ? 'min-h-16' : 'min-h-row'
  const strip = (
    <ol ref={list} aria-label={t('ui.week.label')} className={cn('m-0 grid list-none grid-cols-7 gap-1 p-0', className)}>
      {days.map((day) => {
        const label = spoken(t, day)
        const content = (
          <>
            <span aria-hidden className={cn('text-xs leading-[1.2]', day.today ? 'font-bold text-foreground' : 'text-muted-foreground')}>
              {day.letter}
            </span>
            <span
              role={day.onSelect ? undefined : 'img'}
              aria-label={day.onSelect ? undefined : label}
              data-fill={day.state === 'done' ? '' : undefined}
              className={cn(
                'box-border flex size-[34px] items-center justify-center rounded-pill text-sm tabular-nums',
                day.state === 'done' && 'bg-ember font-bold text-on-ember',
                day.state === 'rest' && 'bg-mark text-muted-foreground',
                day.state === 'planned' && 'border-2 border-subtle font-bold text-foreground',
                // Si te "Kjo javë": × brenda një vije të hollë, pra lexohet edhe pa ngjyrë (V266g).
                day.state === 'skipped' && 'border border-subtle text-muted-foreground',
                day.state === 'missed' && 'border-2 border-dashed border-muted-foreground font-bold text-muted-foreground',
                day.today && day.state !== 'done' && 'border-2 border-ember-text',
                day.today && day.state === 'done' && 'outline-2 outline-offset-2 outline-ember-text',
              )}
            >
              {day.state === 'skipped' ? '×' : day.day}
            </span>
            {days.some((other) => other.dots) ? <span className="flex h-1.5 items-center">{day.dots ? <Dots dots={day.dots} /> : null}</span> : null}
          </>
        )
        return (
          <li key={day.key} className="flex">
            {day.onSelect ? (
              <button type="button" aria-label={label} onClick={day.onSelect} className={cn('flex flex-1 flex-col items-center justify-center gap-1 rounded-md', rowHeight)}>
                {content}
              </button>
            ) : (
              <div className={cn('flex flex-1 flex-col items-center justify-center gap-1', rowHeight)}>{content}</div>
            )}
          </li>
        )
      })}
    </ol>
  )
  if (!days.some((day) => day.state === 'missed' || day.state === 'skipped')) return strip
  const has = (state: WeekDayState) => days.some((day) => day.state === state)
  const legend = [
    { key: 'ui.week.legend.done', swatch: 'bg-ember' },
    ...(has('missed') ? [{ key: 'ui.week.legend.missed', swatch: 'border-2 border-dashed border-muted-foreground' } as const] : []),
    ...(has('skipped') ? [{ key: 'sot.week.legend.skipped', swatch: null } as const] : []),
    { key: 'ui.week.legend.planned', swatch: 'border-2 border-subtle' },
    { key: 'ui.week.legend.rest', swatch: 'bg-mark' },
  ] as const
  return (
    <div className="flex flex-col gap-2">
      {strip}
      <div aria-hidden className="flex flex-wrap gap-x-3.5 gap-y-1 text-xs text-muted-foreground">
        {legend.map((item) => (
          <span key={item.key} className="flex items-center gap-1.5">
            {item.swatch ? <span className={cn('box-border size-3 rounded-pill', item.swatch)} /> : <span className="flex size-3 items-center justify-center">×</span>}
            {t(item.key)}
          </span>
        ))}
      </div>
    </div>
  )
}
