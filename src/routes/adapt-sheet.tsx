import { type ReactNode, type Ref, useEffect, useRef, useState } from 'react'
import { Sheet } from '@/components/layout/sheet'
import { Button } from '@/components/ui/button'
import { ExercisePhoto } from '@/components/ui/exercise-photo'
import { Icon } from '@/components/ui/icons'
import { adaptFrom, adaptSource, type AdaptSource } from '@/data/adapt'
import { store, useLocalQuery } from '@/data/app-data'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import { type AdaptedSlot, type AdaptOptions, type AdaptPlace, type AdaptResult, lightTarget, needsPlace, NO_ADAPT, timeChoices } from '@/program/adapt'
import { type Joint, JOINTS } from '@/program/joint-load'
import { type LibraryExercise, loadLibrary } from '@/program/library'
import type { Target } from '@/program/types'
import { adaptState, adaptSummary, splitChanges } from './adapt-format'
import { targetText } from './session-format'

// "Përshtate për sot" (V181, SPEC §0.3z): tri pyetje dhe poshtë tyre çfarë ndryshon, para se të vendoset. Hapet nga Sot
// (poshtë kartës së stërvitjes) dhe nga lista e ushtrimeve të seancës. Koha dhe numri i ushtrimeve rrinë te fundi i
// fletës, gjithnjë të dukshme mbi butonin. Fleta vetëm tregon; ruajtjen e bën ekrani që e hapi (`onApply`).

const FOCUS_RING = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground'

/** Çip 44 px që zgjidhet; teksti në sentence case, i zgjedhuri në bojë. */
function Choice({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        'min-h-touch shrink-0 rounded-md border px-3.5 text-[15px] font-semibold tabular-nums',
        FOCUS_RING,
        selected ? 'border-foreground bg-foreground text-background' : 'border-surface-border bg-surface-2 text-foreground',
      )}
    >
      {children}
    </button>
  )
}

function Question({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <section aria-label={label} className="flex shrink-0 flex-col gap-2">
      <h3 className="type-body-strong">{label}</h3>
      <div role="group" aria-label={label} className="flex flex-wrap gap-2">
        {children}
      </div>
      {hint ? <p className="type-caption text-muted-foreground">{hint}</p> : null}
    </section>
  )
}

/** Biblioteka e ushtrimeve, e lexuar kur hapet fleta. */
function useLibrary(): LibraryExercise[] | null {
  const [library, setLibrary] = useState<LibraryExercise[] | null>(null)
  useEffect(() => {
    let cancelled = false
    void loadLibrary().then((items) => {
      if (!cancelled) setLibrary(items)
    })
    return () => {
      cancelled = true
    }
  }, [])
  return library
}

export interface AdaptChoice {
  options: AdaptOptions
  library: LibraryExercise[]
}

interface SheetProps {
  busy: boolean
  /** Butoni kryesor sipas ekranit: "Fillo kështu" te Sot, "Përshtate" te seanca. */
  action: (changed: boolean) => ReactNode
  onApply: (choice: AdaptChoice) => void
  /** "Kthe planin e plotë": vetëm te seanca me një përshtatje. */
  onRestore?: () => void
  onClose: () => void
}

export function AdaptSheet({ busy, action, onApply, onRestore, onClose }: SheetProps) {
  const i18n = useI18n()
  const { t } = i18n
  const preview = useRef<HTMLElement>(null)
  const source = useLocalQuery(() => adaptSource(store), [])
  const library = useLibrary()
  const [chosen, setChosen] = useState<AdaptOptions | null>(null)
  // Një fletë e vetme para dhe pas leximit: një e dytë do të hapej nga e para dhe do të merrte fokusin përsëri.
  if (!source || !library) {
    return (
      <Sheet title={t('adapt.title')} description={t('adapt.text')} onClose={onClose}>
        <p role="status" className="min-h-[320px] type-body text-muted-foreground">
          {t('adapt.loading')}
        </p>
      </Sheet>
    )
  }
  const options = chosen ?? source.initial
  const result = adaptFrom(source, library, options)
  const left = result.slots.filter((slot, index) => slot.sets > source.slots[index].done).length

  // Pranë butonit, ndryshimet me emra (V217): pjesa e plotë mbetet poshtë pyetjeve.
  const summary = result.changed && left > 0 ? adaptSummary(i18n, source, result, (slot) => source.exercises[slot.exerciseId]?.name ?? '') : null

  const footer = (
    <div className="flex flex-col gap-2.5">
      {summary ? (
        <button
          type="button"
          onClick={() => {
            preview.current?.scrollIntoView({ block: 'start' })
          }}
          className={cn('flex min-h-touch w-full items-center gap-2 rounded-md text-left type-body tabular-nums', FOCUS_RING)}
        >
          <span className="min-w-0 flex-1">{summary}</span>
          <Icon name="chevron-poshte" size={20} className="shrink-0 text-muted-foreground" />
        </button>
      ) : null}
      {left > 0 ? (
        <p aria-live="polite" className="flex items-baseline justify-between gap-3 tabular-nums">
          <span className="type-title">
            {result.minutesAfter === result.minutesBefore ? (
              t('adapt.time.minutes', { minutes: result.minutesAfter })
            ) : (
              <>
                <span aria-hidden>{t('adapt.minutes', { before: result.minutesBefore, after: result.minutesAfter })}</span>
                <span className="sr-only">{t('adapt.minutesSpoken', { before: result.minutesBefore, after: result.minutesAfter })}</span>
              </>
            )}
          </span>
          <span className="type-body text-muted-foreground">{t('adapt.exercises', { count: left })}</span>
        </p>
      ) : (
        <p role="status" className="type-body">
          {t(source.slots.some((slot) => slot.done > 0) ? 'adapt.nothingLeft' : 'adapt.nothing')}
        </p>
      )}
      <Button
        variant="primary"
        size="lg"
        className="w-full"
        aria-busy={busy || undefined}
        disabled={left === 0 || (source.sessionId !== null && !result.changed && source.current === null)}
        onClick={() => {
          if (!busy) onApply({ options, library })
        }}
      >
        {action(result.changed)}
      </Button>
      {onRestore && source.current ? (
        <Button variant="ghost" size="default" className="w-full" disabled={busy} onClick={onRestore}>
          {t('adapt.restore')}
        </Button>
      ) : null}
    </div>
  )

  return (
    <Sheet title={t('adapt.title')} description={t('adapt.text')} onClose={onClose} footer={footer}>
      <div className="flex flex-col gap-5">
        <Questions source={source} library={library} options={options} onChange={setChosen} />
        <Preview ref={preview} source={source} result={result} touched={options.minutes !== null || options.place !== 'plan' || options.avoid.length > 0} />
      </div>
    </Sheet>
  )
}

function Questions({ source, library, options, onChange }: { source: AdaptSource; library: LibraryExercise[]; options: AdaptOptions; onChange: (options: AdaptOptions) => void }) {
  const { t } = useI18n()
  const { minutesBefore } = adaptFrom(source, library, NO_ADAPT)
  const started = source.slots.some((slot) => slot.done > 0)
  const places = needsPlace(source.slots, source.exercises)
  const times = [...new Set([...timeChoices(minutesBefore), ...(source.initial.minutes === null ? [] : [source.initial.minutes])])].sort((a, b) => b - a)
  const placeOptions = (['plan', 'home', 'none'] as const).filter((place: AdaptPlace) => place === 'plan' || places[place] || options.place === place)
  const change = (next: Partial<AdaptOptions>) => onChange({ ...options, ...next })
  const toggle = (joint: Joint) => change({ avoid: JOINTS.filter((item) => (item === joint) !== options.avoid.includes(item)) })
  return (
    <>
      {times.length ? (
        <Question label={t(started ? 'adapt.timeLeft' : 'adapt.time')}>
          <Choice selected={options.minutes === null} onClick={() => change({ minutes: null })}>
            {t('adapt.time.plan', { minutes: minutesBefore })}
          </Choice>
          {times.map((minutes) => (
            <Choice key={minutes} selected={options.minutes === minutes} onClick={() => change({ minutes })}>
              {t('adapt.time.minutes', { minutes })}
            </Choice>
          ))}
        </Question>
      ) : null}
      {placeOptions.length > 1 ? (
        <Question label={t('adapt.place')} hint={options.place === 'plan' ? undefined : t('adapt.place.homeText')}>
          {placeOptions.map((place) => (
            <Choice key={place} selected={options.place === place} onClick={() => change({ place })}>
              {t(`adapt.place.${place}`)}
            </Choice>
          ))}
        </Question>
      ) : null}
      <Question label={t('adapt.pain')} hint={options.avoid.length ? t('adapt.painText') : undefined}>
        {JOINTS.map((joint) => (
          <Choice key={joint} selected={options.avoid.includes(joint)} onClick={() => toggle(joint)}>
            {t(`adapt.joint.${joint}`)}
          </Choice>
        ))}
      </Question>
    </>
  )
}

/** Çfarë ndryshon, ushtrim për ushtrim: të ndërruarat, të shkurtuarat, "Sot jo", dhe sa mbeten si në plan. */
function Preview({ source, result, touched, ref }: { source: AdaptSource; result: AdaptResult; touched: boolean; ref: Ref<HTMLElement> }) {
  const { t } = useI18n()
  const name = (slot: AdaptedSlot) => source.exercises[slot.exerciseId]?.name ?? ''
  const { changed, dropped, stopped, kept } = splitChanges(source, result)
  return (
    <section ref={ref} aria-label={t('adapt.preview')} className="flex flex-col gap-1 border-t border-border pt-4">
      <h3 className="type-label text-muted-foreground">{t('adapt.preview')}</h3>
      {result.changed ? (
        <>
          <ul className="flex flex-col">
            {changed.map((slot) => (
              <li key={slot.slotId} className="border-t border-border py-2 first:border-t-0">
                <ChangedRow slot={slot} plan={source.slots.find((entry) => entry.slotId === slot.slotId)!.target} from={name(slot)} libraryId={slot.swap?.id ?? source.exercises[slot.exerciseId]?.libraryId ?? null} />
              </li>
            ))}
            {stopped.map((slot) => (
              <li key={slot.slotId} className="flex min-h-row flex-col justify-center border-t border-border py-2 first:border-t-0">
                <span className="type-body-strong">{name(slot)}</span>
                <span className="type-caption text-muted-foreground">{t('adapt.stopped')}</span>
              </li>
            ))}
          </ul>
          {dropped.length ? (
            <p className="type-body">
              <span className="font-semibold">{t('adapt.dropped')}: </span>
              <span className="text-muted-foreground">{dropped.map(name).join(', ')}</span>
            </p>
          ) : null}
          {kept > 0 ? <p className="type-body text-muted-foreground tabular-nums">{t('adapt.kept', { count: kept })}</p> : null}
        </>
      ) : (
        <p className="type-body text-muted-foreground">{t(touched ? 'adapt.same' : 'adapt.pick')}</p>
      )}
    </section>
  )
}

function ChangedRow({ slot, plan, from, libraryId }: { slot: AdaptedSlot; plan: Target; from: string; libraryId: string | null }) {
  const texts = useI18n()
  const { t } = texts
  const light = slot.light ? lightTarget(slot.light, plan, slot.lightDay) : null
  const detail = [slot.swap ? t('adapt.swap', { exercise: from }) : null, light ? targetText(light, texts) : null].filter(Boolean).join(' · ')
  return (
    <div className="flex min-h-touch items-center gap-3">
      <ExercisePhoto libraryId={libraryId} size="square" ground="card" />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="type-body-strong">{slot.swap?.name ?? from}</span>
        {detail ? <span className="type-caption text-muted-foreground tabular-nums">{detail}</span> : null}
      </span>
      {slot.sets === slot.planSets ? null : (
        <span className="shrink-0 type-body tabular-nums">
          <span aria-hidden>{t('adapt.sets', { before: slot.planSets, after: slot.sets })}</span>
          <span className="sr-only">{t('adapt.setsSpoken', { before: slot.planSets, after: slot.sets })}</span>
        </span>
      )}
    </div>
  )
}

/** Rreshti në krye të listës së ushtrimeve të seancës: hap fletën dhe thotë çfarë vlen tani. */
export function AdaptRow({ onOpen }: { onOpen: () => void }) {
  const i18n = useI18n()
  const { t } = i18n
  const source = useLocalQuery(() => adaptSource(store), [])
  if (!source?.slots.some((slot) => slot.done < slot.sets)) return null
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      onClick={onOpen}
      className={cn('flex min-h-row w-full shrink-0 items-center gap-3 rounded-lg border border-subtle px-3 py-2 text-left', FOCUS_RING)}
    >
      <Icon name="nderro" size={20} className="shrink-0 text-muted-foreground" />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="type-body-strong">{t('adapt.title')}</span>
        <span className="type-caption text-muted-foreground tabular-nums">{adaptState(i18n, source.current) ?? t('adapt.row')}</span>
      </span>
      <Icon name="hap" size={20} className="shrink-0 text-muted-foreground" />
    </button>
  )
}
