import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icons'
import { useI18n } from '@/i18n/use-i18n'
import { RHYTHM } from '@/program/rhythm'
import type { RhythmTimer } from './session-rhythm-hook'

// Rrethi i ritmit (V228a, c, d), në vendin e stepper-it me të njëjtën lartësi: mbushet me ngritjen dhe zbrazet me
// uljen; prekja e ndal. Me lëvizje të reduktuar rrethi rri, mbeten fjala dhe numri.

export function RhythmDial({ timer, onStop }: { timer: RhythmTimer; onStop: () => void }) {
  const { t, fmt } = useI18n()
  const { view, tempo } = timer
  if (!view) return null
  const prep = view.phase === 'prep'
  const word = prep ? t('rhythm.ready') : t(view.phase === 'up' ? 'rhythm.up' : 'rhythm.down')
  const side = (label: string, value: number, more: string, less: string, change: (value: number) => void) => (
    <div className="flex flex-col items-center justify-between">
      <Button variant="secondary" ground="card" size="icon" aria-label={more} disabled={value >= RHYTHM.maxS} onClick={() => change(value + 1)}>
        <Icon name="plus" size={20} />
      </Button>
      <span className="flex flex-col items-center leading-[1.2]">
        <span className="type-caption text-muted-foreground">{label}</span>
        <span className="text-[17px] font-bold tabular-nums">{fmt.unit(value, 's')}</span>
      </span>
      <Button variant="secondary" ground="card" size="icon" aria-label={less} disabled={value <= RHYTHM.minS} onClick={() => change(value - 1)}>
        <span aria-hidden className="text-2xl leading-none">
          −
        </span>
      </Button>
    </div>
  )
  return (
    <div role="group" aria-label={t('rhythm.group')} className="grid h-[152px] grid-cols-[1fr_152px_1fr]">
      {side(t('rhythm.downLabel'), tempo.downS, t('rhythm.downMore'), t('rhythm.downLess'), (downS) => timer.setTempo({ ...tempo, downS }))}
      <button
        type="button"
        aria-label={t('rhythm.stop')}
        onClick={onStop}
        className="relative flex size-[152px] flex-col items-center justify-center overflow-hidden rounded-full border-2 border-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
      >
        <span
          aria-hidden
          data-rhythm-fill
          className="absolute inset-x-0 bottom-0 bg-subtle transition-[height] duration-100 ease-linear motion-reduce:hidden"
          style={{ height: `${(view.phase === 'prep' ? 0 : view.level) * 100}%` }}
        />
        <span aria-hidden className="relative font-display text-[64px] leading-[0.9] font-extrabold tabular-nums">
          {fmt.number(view.phase === 'prep' ? view.left : view.reps)}
        </span>
        <span aria-hidden className="relative type-title">
          {word}
        </span>
      </button>
      {side(t('rhythm.upLabel'), tempo.upS, t('rhythm.upMore'), t('rhythm.upLess'), (upS) => timer.setTempo({ ...tempo, upS }))}
      <p aria-live="polite" className="sr-only">
        {prep ? word : t('rhythm.count', { count: view.reps })}
      </p>
    </div>
  )
}
