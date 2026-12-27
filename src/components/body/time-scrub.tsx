import { useEffect, useEffectEvent, useState } from 'react'
import { buttonVariants } from '@/components/ui/button-variants'
import { Icon } from '@/components/ui/icons'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'

// Rrëshqitësi i kohës te Trupi (SPEC §0.3ah, V230): ndalesat, "Luaj" dhe fjala e ndalesës, i njëjti te
// Rikuperimi, Volumi javor dhe Makina e kohës. Rrëshqitësi është `input type="range"`, ndaj punon me
// gisht, me tastierë dhe me lexuesin e ekranit (`aria-valuetext` thotë fjalën dhe "ndalesa 2 nga 5").
// Pozicioni e mban prindi: numër i plotë te një ndalesë, thyesë gjatë luajtjes kur `steps` > 1.

export interface ScrubStop {
  key: string
  /** Fjala e ndalesës: "Tani", "E hënë, 18:00", "8 nëntor". */
  word: string
  /** Parashikimi: shenja dhe fjala në `data`. */
  forecast?: boolean
}

export interface TimeScrubProps {
  stops: ScrubStop[]
  position: number
  onPosition: (position: number) => void
  /** Emri i rrëshqitësit për lexuesin e ekranit. */
  label: string
  /** Emri i butonit "Luaj" ("Luaj javën"). */
  playLabel: string
  /** Sa zgjat një ndalesë gjatë luajtjes. */
  stopMs: number
  /** Në sa hapa rrjedh mes dy ndalesave; me lëvizje të reduktuar gjithnjë 1. */
  steps?: number
  /** Ekrani e tregon vetë fjalën e ndalesës me shkronja të mëdha (Makina e kohës). */
  hideWord?: boolean
}

const TICK_MS = 50
const reducedMotion = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

export function TimeScrub({ stops, position, onPosition, label, playLabel, stopMs, steps = 1, hideWord = false }: TimeScrubProps) {
  const { t } = useI18n()
  const [playing, setPlaying] = useState(false)
  const last = stops.length - 1
  const index = Math.min(Math.max(Math.round(position), 0), Math.max(last, 0))
  const report = useEffectEvent(onPosition)

  useEffect(() => {
    if (!playing) return
    const whole = reducedMotion() ? 1 : steps
    // Pozicioni vjen nga koha e kaluar: një telefon i ngadaltë kapërcen hapa, por luajtja zgjat njësoj.
    const started = Date.now()
    let shown = 0
    const timer = setInterval(() => {
      const next = Math.min(Math.floor(((Date.now() - started) / stopMs) * whole) / whole, last)
      if (next !== shown) {
        shown = next
        report(next)
      }
      if (next >= last) setPlaying(false)
    }, TICK_MS)
    return () => clearInterval(timer)
  }, [playing, last, stopMs, steps])

  if (last < 1) return null
  const stop = stops[index]
  return (
    <div className="flex flex-col">
      <p className={cn(hideWord ? 'sr-only' : 'type-body-strong tabular-nums', stop.forecast && 'text-data')}>{stop.word}</p>
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          aria-label={playing ? t('bodytime.scrub.pause') : playLabel}
          onClick={() => {
            if (!playing) onPosition(0)
            setPlaying(!playing)
          }}
          className={buttonVariants({ variant: 'secondary', ground: 'page', size: 'icon' })}
        >
          <Icon name={playing ? 'pauze' : 'luaj'} size={20} />
        </button>
        <div className="relative min-w-0 flex-1">
          <input
            type="range"
            min={0}
            max={last}
            step={1}
            value={index}
            onChange={(event) => {
              setPlaying(false)
              onPosition(Number(event.currentTarget.value))
            }}
            aria-label={label}
            aria-valuetext={t('bodytime.scrub.stop', { word: stop.word, index: index + 1, total: stops.length })}
            className="time-range block"
          />
          {/* Shenjat e ndalesave nën gjurmë; doreza 28 px lëviz 14 px brenda çdo skaji. */}
          <span aria-hidden className="pointer-events-none absolute inset-x-[14px] bottom-1 h-1.5">
            {stops.map((item, order) => (
              <span
                key={item.key}
                className={cn('absolute top-0 h-1.5 w-0.5 -translate-x-1/2 rounded-pill', item.forecast ? 'bg-data' : order <= index ? 'bg-foreground' : 'bg-subtle')}
                style={{ left: `${(order / last) * 100}%` }}
              />
            ))}
          </span>
        </div>
      </div>
    </div>
  )
}
