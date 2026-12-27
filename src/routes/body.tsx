import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { BodyFigure } from '@/components/body/body-figure'
import { MuscleCard } from '@/components/body/muscle-card'
import { TimeScrub } from '@/components/body/time-scrub'
import { ProgressHeader } from '@/components/layout/progress-tabs'
import { Sheet } from '@/components/layout/sheet'
import { buttonVariants } from '@/components/ui/button-variants'
import { Icon } from '@/components/ui/icons'
import { surfaceClass } from '@/components/ui/surface'
import { store, useLocalQuery } from '@/data/app-data'
import { type BodyGroup, type BodyScrubView, bodyScrubView } from '@/data/body'
import { libraryExercisesFor, WEEKLY_TARGET } from '@/body/body-map'
import { type LibraryExercise, loadLibrary } from '@/program/library'
import { MUSCLE_GROUPS } from '@/program/muscles'
import { equipmentName, muscleName } from '@/i18n/domain'
import type { I18n } from '@/i18n'
import { useI18n } from '@/i18n/use-i18n'
import { onAppResume } from '@/lib/app-visibility'
import { cn } from '@/lib/cn'
import { useToday } from '@/lib/use-today'
import { webglAvailable } from '@/lib/webgl'
import {
  type BodyMode,
  cardRecovery,
  cardWeek,
  groupRole,
  joinNames,
  keyName,
  LEVEL_STYLE,
  levelLabel,
  modeStyle,
  programSummary,
  RECOVERY_ORDER,
  RECOVERY_STYLE,
  setsText,
  sinceText,
  targetText,
  untilText,
  volumeNote,
} from './body-format'
import { MuscleWeeksButton } from './muscle-weeks'

// Trupi (SPEC §11, TH-19, V53; bordet "Trupi", "Natë · Trupi", "Ditë · Trupi" dhe faqja "Trupi 3D ·
// drita dhe kamera"). Modeli 3D tregon rikuperimin ose volumin e javës me ngjyrat dhe shkëlqimin e
// Vrullit, me kamerën e lirë dhe shinën e këndeve; pa WebGL, figura 2D përpara dhe mbrapa me të njëjtat
// ngjyra. Prekja e një muskuli e fokuson: karta poshtë majtas me vijën te muskuli thotë rikuperimin
// dhe javën e grupit, dhe rreshti i saj i fundit hap fletën e grupit (?muskuli=id). Legjenda është me
// fjalë dhe lista poshtë ka të njëjtat vlera. Kreu është ai i Progresit (V2-E3-30); veprimet para profilit: Shtresat dhe Trupi sipas matjeve.

const BodyModel = lazy(() => import('@/components/body/body-model'))

const groupOf = (keys: string[]) => MUSCLE_GROUPS.find((group) => keys.some((key) => group.keys.includes(key)))

/** Butoni i ikonës te kreu: 44 px, i mbushur mbi sfondin e faqes. */
const headerAction = buttonVariants({ variant: 'secondary', ground: 'page', size: 'icon' })

function BodyHeader() {
  const { t } = useI18n()
  return (
    <ProgressHeader
      active="body"
      actions={
        <>
          <Link to="/progresi/trupi/shtresat" aria-label={t('bodyModel.layers')} className={headerAction}>
            <Icon name="shtresat" size={20} />
          </Link>
          <Link to="/progresi/trupi/matjet" aria-label={t('bodyModel.byMeasurements')} className={headerAction}>
            <Icon name="matja" size={20} />
          </Link>
        </>
      }
    />
  )
}

export function BodyPage() {
  const i18n = useI18n()
  const { t } = i18n
  const today = useToday()
  const now = new Date(`${today}T12:00:00`)
  // "Tani" dhe ora e stërvitjes së radhës vjetrohen edhe brenda ditës: rillogariten kur app-i kthehet përpara.
  const [resumed, setResumed] = useState(0)
  const view = useLocalQuery(() => bodyScrubView(store, new Date()), [today, resumed])
  // Ndalesat e rrëshqitësit (V230): orët që vijnë te Rikuperimi ("Tani" te 0), ditët e javës te Volumi (null: sot).
  const [hourAt, setHourAt] = useState(0)
  const [dayAt, setDayAt] = useState<number | null>(null)
  useEffect(
    () =>
      onAppResume(() => {
        setHourAt(0)
        setResumed((count) => count + 1)
      }),
    [],
  )
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const mode: BodyMode = params.get('pamja') === 'volumi' ? 'volumi' : 'rikuperimi'
  const [three] = useState(webglAvailable)
  // Muskuli i prekur te modeli 3D: grupi theksohet dhe kamera i afrohet.
  // `request` rritet me çdo prekje, që e njëjta zgjedhje pas një rrotullimi ta afrojë përsëri kamerën.
  const [focus, setFocus] = useState<{ id: string; request: number } | null>(null)
  const hour = view ? Math.min(hourAt, view.ready.stops.length - 1) : 0
  const day = view ? Math.min(dayAt ?? view.week.length - 1, view.week.length - 1) : 0
  // Dita e kaluar e zgjedhur te Volumi: setet dhe tekstet janë vetëm deri atëherë.
  const until = view && mode === 'volumi' && day < view.week.length - 1 ? view.week[day].date : undefined
  const groups = view ? (mode === 'volumi' ? view.week[day].groups : view.ready.stops[hour].groups) : undefined
  const byId = useMemo(() => new Map((groups ?? []).map((entry) => [entry.group.id, entry])), [groups])
  const entryOf = useCallback((keys: string[]) => byId.get(groupOf(keys)?.id ?? ''), [byId])
  // Ngjyra e çdo çelësi te modeli 3D; funksion i ri vetëm kur ndryshojnë të dhënat, pamja ose gjuha.
  const paintKey = useCallback(
    (key: string) => {
      const entry = entryOf([key])
      return entry ? modeStyle(i18n, mode, entry).tone : null
    },
    [entryOf, mode, i18n],
  )
  if (!view || !groups) {
    return (
      <div className="flex flex-col gap-2.5">
        <BodyHeader />
        <div aria-hidden className="h-[480px] rounded-xl bg-surface" />
      </div>
    )
  }
  const open = (id: string) => setParams((current) => (current.set('muskuli', id), current))
  const focused = focus ? byId.get(focus.id) : undefined
  const program = focused ? programSummary(i18n, focused.program) : null
  const mapLabel = mode === 'volumi' ? t('bodyModel.map.volume') : t('bodyModel.map.recovery')
  const setMode = (next: BodyMode) => setParams((current) => (current.set('pamja', next), current), { replace: true })
  const opened = byId.get(params.get('muskuli') ?? '')
  // Radha është ajo e tanishme: gjatë luajtjes ndryshojnë vlerat, jo vendi i rreshtave.
  const sorted = [...view.groups].sort((a, b) =>
    mode === 'volumi'
      ? b.load - a.load || a.group.name.localeCompare(b.group.name)
      : RECOVERY_ORDER.indexOf(a.recovery) - RECOVERY_ORDER.indexOf(b.recovery) || (a.hours ?? 1e9) - (b.hours ?? 1e9),
  ).map((entry) => byId.get(entry.group.id)!)
  // Te një ndalesë tjetër nga "Tani", fleta e thotë për cilin çast është rikuperimi.
  const later = mode === 'rikuperimi' && hour > 0 ? stopWord(i18n, view.ready.stops[hour].at, hour, view.ready.stops[0].at) : null
  const legend =
    mode === 'volumi'
      ? LEVEL_STYLE.map((style, level) => ({ key: style.swatch, swatch: style.swatch, label: levelLabel(i18n, level as 0 | 1 | 2 | 3) }))
      : RECOVERY_ORDER.map((status) => ({
          key: status,
          swatch: RECOVERY_STYLE[status].swatch,
          label: t('bodyModel.legendItem', { label: t(`bodyModel.recovery.${status}`), range: t(`bodyModel.range.${status}`) }),
        }))

  return (
    <div className="flex flex-col gap-2.5">
      <BodyHeader />

      <div role="radiogroup" aria-label={t('bodyModel.view')} className={cn(surfaceClass, 'grid grid-cols-2 gap-1 rounded-[14px] p-1')}>
        {(
          [
            ['rikuperimi', t('bodyModel.mode.recovery')],
            ['volumi', t('bodyModel.mode.volume')],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={mode === value}
            onClick={() => setMode(value)}
            className={cn(
              'h-11 rounded-sm font-display text-lg font-bold outline-none focus-visible:outline-2 focus-visible:outline-foreground',
              mode === value ? 'bg-foreground text-background' : 'text-muted-foreground',
            )}
          >
            {label}
          </button>
        ))}
      </div>

      <section aria-label={mapLabel} className={cn(surfaceClass, 'relative h-[372px] shrink-0 overflow-hidden rounded-xl')}>
        {three ? (
          <Suspense fallback={null}>
            <BodyModel
              className="h-full"
              paint={paintKey}
              onPick={(key) => {
                const group = key ? groupOf([key]) : undefined
                setFocus((current) => (group ? { id: group.id, request: (current?.request ?? 0) + 1 } : null))
              }}
              controls
              focus={focused?.group.keys ?? null}
              focusRequest={focus?.request}
              overlayAt="card"
              leader
              overlay={
                focused ? (
                  <MuscleCard
                    title={muscleName(t, focused.group.id)}
                    swatch={modeStyle(i18n, mode, focused).swatch}
                    lines={[cardRecovery(i18n, focused), cardWeek(i18n, focused, until)]}
                    more={program?.first ?? t('bodyModel.card.more')}
                    others={program?.others}
                    moreLabel={t('bodyModel.chip.more', { name: muscleName(t, focused.group.id) })}
                    onOpen={() => open(focused.group.id)}
                    onClear={() => setFocus(null)}
                  />
                ) : null
              }
              label={mapLabel}
            />
          </Suspense>
        ) : (
          <BodyFigure
            primary={[]}
            scale={2.3}
            className="h-full justify-center"
            label={mapLabel}
            paint={(keys) => {
              const entry = entryOf(keys)
              return entry ? modeStyle(i18n, mode, entry).fill : null
            }}
            onPick={(keys) => {
              const group = groupOf(keys)
              if (group) open(group.id)
            }}
            pickLabel={(keys) => {
              const entry = entryOf(keys)
              return entry ? `${muscleName(t, entry.group.id)}, ${modeStyle(i18n, mode, entry).text}` : ''
            }}
          />
        )}
      </section>

      {mode === 'volumi' ? (
        <TimeScrub
          key="java"
          stops={view.week.map((entry, index) => ({
            key: entry.date,
            word: index === view.week.length - 1 ? t('bodytime.week.today') : capitalize(i18n.fmt.date(new Date(`${entry.date}T12:00:00`))),
          }))}
          position={day}
          onPosition={(next) => setDayAt(Math.round(next))}
          label={t('bodytime.week.slider')}
          playLabel={t('bodytime.week.play')}
          stopMs={500}
        />
      ) : (
        <ReadyScrub view={view} index={hour} onIndex={setHourAt} />
      )}

      <ul aria-label={t('bodyModel.legend')} className="flex flex-wrap gap-x-3 gap-y-1.5 type-caption">
        {legend.map((item) => (
          <li key={item.key} className="flex items-center gap-1.5">
            <span aria-hidden className={cn('size-3 shrink-0 rounded-[3px]', item.swatch)} />
            {item.label}
          </li>
        ))}
      </ul>

      <section aria-label={t('bodyModel.muscles')} className="flex flex-col">
        <ul className="flex flex-col">
          {sorted.map((entry) => {
            const style = modeStyle(i18n, mode, entry)
            const name = muscleName(t, entry.group.id)
            return (
              <li key={entry.group.id}>
                <button
                  type="button"
                  aria-label={`${name}, ${style.value}`}
                  onClick={() => open(entry.group.id)}
                  className="flex min-h-[46px] w-full items-center justify-between gap-2.5 border-b border-border text-left outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground"
                >
                  <span className="min-w-0 break-words type-body-strong">{name}</span>
                  <span className="flex shrink-0 items-baseline gap-2">
                    <span className="type-caption text-muted-foreground">{style.detail}</span>
                    <span className="font-display text-xl font-bold tabular-nums">{style.value}</span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
        <p className="pt-2 type-caption text-muted-foreground">
          {mode === 'volumi'
            ? volumeNote(
                i18n,
                groups.map((entry) => ({ id: entry.group.id, load: entry.load })),
                now,
                until,
              )
            : t('bodyModel.recoveryNote')}
        </p>
      </section>

      {opened ? <MuscleSheet entry={opened} later={later} until={until} onClose={() => navigate(-1)} /> : null}
    </div>
  )
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/** "Tani", pastaj "E hënë, 18:00"; një ditë pas javës (pauza, V261g) thuhet me datë: "E hënë, 4 janar, 18:00". */
const stopWord = ({ t, fmt }: I18n, at: Date, index: number, now: Date) =>
  index === 0 ? t('bodytime.ready.now') : `${capitalize(at.getTime() - now.getTime() > 6 * 86_400_000 ? fmt.date(at) : fmt.weekday(at))}, ${fmt.time(at)}`

/** Gati për nesër (V230a): rrëshqitësi nga "Tani" te stërvitja e radhës dhe fjalia e ndalesës. */
function ReadyScrub({ view, index, onIndex }: { view: BodyScrubView; index: number; onIndex: (index: number) => void }) {
  const i18n = useI18n()
  const { t, lang } = i18n
  const { stops, workout } = view.ready
  const { groups } = stops[index]
  const waiting = workout.filter((id) => groups.find((entry) => entry.group.id === id)?.recovery !== 'gati')
  return (
    <div className="flex flex-col gap-1.5">
      <TimeScrub
        stops={stops.map((stop, order) => ({ key: stop.at.toISOString(), word: stopWord(i18n, stop.at, order, stops[0].at) }))}
        position={index}
        onPosition={(next) => onIndex(Math.round(next))}
        label={t('bodytime.ready.slider')}
        playLabel={t('bodytime.ready.play')}
        stopMs={300}
        // Fjalia poshtë nis me fjalën e ndalesës.
        hideWord
      />
      <p className="type-caption text-muted-foreground tabular-nums">
        <span className="font-semibold text-foreground">
          {t('bodytime.ready.summary', { when: stopWord(i18n, stops[index].at, index, stops[0].at), ready: groups.filter((entry) => entry.recovery === 'gati').length, total: groups.length })}
        </span>
        {workout.length > 0 ? (
          <span className="block">
            {waiting.length > 0
              ? t('bodytime.ready.waiting', { names: joinNames(i18n, waiting.map((id) => muscleName(t, id).toLocaleLowerCase(lang))) })
              : t('bodytime.ready.all')}
          </span>
        ) : null}
      </p>
    </div>
  )
}

function MuscleSheet({ entry, later, until, onClose }: { entry: BodyGroup; later: string | null; until?: string; onClose: () => void }) {
  const i18n = useI18n()
  const { t } = i18n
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
  const exercises = library ? libraryExercisesFor(library, entry.group) : []
  const row = 'flex min-h-12 items-center justify-between gap-3 border-t border-border first:border-t-0'
  return (
    <Sheet title={muscleName(t, entry.group.id)} onClose={onClose}>
      <p className="type-caption text-muted-foreground italic">{entry.latin}</p>
      <p className="type-body-l">{groupRole(i18n, entry.group.id)}</p>
      <dl className="flex flex-col tabular-nums">
        <div className={row}>
          <dt className="type-body">{later ? t('bodytime.ready.sheet', { when: later }) : t('bodyModel.sheet.recovery')}</dt>
          <dd className="text-right type-caption text-muted-foreground">
            <span className="block font-semibold text-foreground">{t(`bodyModel.recovery.${entry.recovery}`)}</span>
            {later ? null : sinceText(i18n, entry.hours)}
          </dd>
        </div>
        <div className={row}>
          <dt className="type-body">{until ? t('bodytime.week.upTo', { date: untilText(i18n, until) }) : t('bodyModel.sheet.week')}</dt>
          <dd className="text-right type-caption text-muted-foreground">
            <span className="block font-semibold text-foreground">{setsText(i18n, entry.load)}</span>
            {t('bodyModel.sheet.target', { status: targetText(i18n, entry.load), min: WEEKLY_TARGET.min, max: WEEKLY_TARGET.max })}
          </dd>
        </div>
      </dl>
      <MuscleWeeksButton group={entry.group.id} />
      {entry.parts.length > 1 ? (
        <>
          <h3 className="type-label text-muted-foreground">{until ? t('bodytime.week.partsUpTo', { date: untilText(i18n, until) }) : t('bodyModel.sheet.parts')}</h3>
          <ul className="flex flex-col tabular-nums">
            {entry.parts.map((part) => (
              <li key={part.key} className={cn(row, 'min-h-11')}>
                <span className="type-body">{keyName(i18n, part.key)}</span>
                <span className="type-caption text-muted-foreground">{setsText(i18n, part.load)}</span>
              </li>
            ))}
            {entry.unsplit > 0 ? (
              <li className={cn(row, 'min-h-11')}>
                <span className="type-body">{t('bodyModel.sheet.unsplit')}</span>
                <span className="type-caption text-muted-foreground">{setsText(i18n, entry.unsplit)}</span>
              </li>
            ) : null}
          </ul>
          <p className="type-caption text-muted-foreground">
            {t('bodyModel.sheet.partsNote')}
            {entry.unsplit > 0 ? ` ${t('bodyModel.sheet.unsplitNote')}` : null}
          </p>
        </>
      ) : null}
      {entry.program.length > 0 ? (
        <>
          <h3 className="type-label text-muted-foreground">{t('bodyModel.sheet.program')}</h3>
          <ul className="flex flex-col">
            {entry.program.map((name) => (
              <li key={name} className={cn(row, 'min-h-11')}>
                <span className="type-body">{name}</span>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      <h3 className="type-label text-muted-foreground">{t('bodyModel.sheet.library')}</h3>
      {library === null ? (
        <p className="type-caption text-muted-foreground">{t('bodyModel.sheet.libraryLoading')}</p>
      ) : (
        <ul className="flex flex-col">
          {exercises.map((exercise) => (
            <li key={exercise.id} className={cn(row, 'min-h-11')}>
              <span className="type-body">{exercise.name}</span>
              <span className="type-caption text-muted-foreground">{equipmentName(t, exercise.equipment)}</span>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  )
}
