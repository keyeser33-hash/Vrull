import { useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { LibraryPicker } from '@/components/forms/library-picker'
import { BackHeader } from '@/components/layout/page'
import { Sheet } from '@/components/layout/sheet'
import { useSheetParam } from '@/components/layout/use-sheet-param'
import { Button } from '@/components/ui/button'
import { ProgressTrack } from '@/components/ui/progress-bar'
import { Segmented } from '@/components/ui/segmented'
import { surfaceClass } from '@/components/ui/surface'
import { store, useLocalQuery } from '@/data/app-data'
import type { ExerciseChoice } from '@/data/exercises'
import { alreadyImported, defaultChoices, importedSummary, importWorkouts, matchNames, type NameMatch, removeImport } from '@/data/workout-import'
import { type ParsedWorkouts, parseWorkoutCsv } from '@/files/workout-csv'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import { useWeightUnit, type WeightUnit } from '@/lib/weight-unit'
import type { CatalogItem } from '@/program/exercise-catalog'
import { loadLibrary } from '@/program/library'

// Importi nga Hevy dhe Strong (V236b): skedari, përmbledhja, ushtrimet që s'u njohën me propozimin e bibliotekës,
// importi me ecuri dhe "Hiqe importin". Leximi dhe shkrimi: files/workout-csv.ts dhe data/workout-import.ts.

/** Mbi këtë madhësi skedari nuk lexohet: 5 000 sete janë nën 1 MB. */
const MAX_BYTES = 15 * 1024 * 1024

type Problem = 'unknown' | 'empty' | 'too_big'

interface Read {
  parsed: ParsedWorkouts
  matches: NameMatch[]
  here: number
}

type Phase =
  | { kind: 'choose'; problem?: Problem }
  | { kind: 'reading' }
  | ({ kind: 'read'; text: string; failed?: boolean } & Read)
  | { kind: 'running'; done: number; total: number }
  | { kind: 'done'; workouts: number; sets: number }

async function readText(text: string, unit: WeightUnit): Promise<Read | Problem> {
  const parsed = parseWorkoutCsv(text, unit)
  if (!parsed.ok) return parsed.problem
  const [{ matches }, here] = await Promise.all([matchNames(store, parsed.workouts), alreadyImported(store, parsed.workouts)])
  return { parsed, matches, here }
}

export function WorkoutImportPage() {
  const { t, fmt } = useI18n()
  const navigate = useNavigate()
  const appUnit = useWeightUnit()
  const [unit, setUnit] = useState<WeightUnit | null>(null)
  const fileUnit = unit ?? appUnit
  const [phase, setPhase] = useState<Phase>({ kind: 'choose' })
  const [changed, setChanged] = useState<Map<string, CatalogItem | null>>(new Map())
  const [picking, openPick, closePick] = useSheetParam('ushtrimi')
  const [removing, openRemove, closeRemove] = useSheetParam('hiq')
  const imported = useLocalQuery(() => importedSummary(store), [])
  const input = useRef<HTMLInputElement>(null)
  const choose = () => input.current?.click()

  const choices = useMemo(
    () => (phase.kind === 'read' ? new Map([...defaultChoices(phase.matches), ...changed]) : new Map<string, CatalogItem | null>()),
    [phase, changed],
  )

  async function open(text: string, nextUnit: WeightUnit) {
    try {
      const read = await readText(text, nextUnit)
      setPhase(typeof read === 'string' ? { kind: 'choose', problem: read } : { kind: 'read', text, ...read })
    } catch {
      setPhase({ kind: 'choose', problem: 'unknown' })
    }
  }

  async function read(file: File) {
    setChanged(new Map())
    if (file.size > MAX_BYTES) return setPhase({ kind: 'choose', problem: 'too_big' })
    setPhase({ kind: 'reading' })
    await open(await file.text().catch(() => ''), fileUnit)
  }

  async function start(current: Extract<Phase, { kind: 'read' }>) {
    setPhase({ kind: 'running', done: 0, total: 0 })
    try {
      const result = await importWorkouts(store, current.parsed.workouts, current.matches, choices, await loadLibrary(), (done, total) =>
        setPhase({ kind: 'running', done, total }),
      )
      setPhase({ kind: 'done', workouts: result.workouts, sets: result.sets })
    } catch {
      setPhase({ ...current, failed: true })
    }
  }

  const unknown = phase.kind === 'read' ? phase.matches.filter((match) => !match.exact) : []
  const pick = picking !== null ? unknown[Number(picking)] : undefined
  const fresh = phase.kind === 'read' ? phase.parsed.workouts.length - phase.here : 0
  const setCount = phase.kind === 'read' ? phase.parsed.workouts.reduce((sum, workout) => sum + workout.exercises.reduce((all, exercise) => all + exercise.sets.length, 0), 0) : 0
  const day = (date: Date) => fmt.date(date, { weekday: false, year: true })
  const answer = (name: string, item: CatalogItem | null) => {
    setChanged((current) => new Map(current).set(name, item))
    void closePick()
  }

  return (
    <div className="flex flex-col gap-3.5">
      <BackHeader title={t('files.import.title')} subtitle={t('files.import.subtitle')} back={t('common.back')} fallback="/cilesimet/llogaria" />
      <input
        ref={input}
        type="file"
        accept=".csv,text/csv,text/comma-separated-values,application/csv,application/vnd.ms-excel,text/plain"
        aria-label={t('files.import.chooseTitle')}
        className="sr-only"
        tabIndex={-1}
        onChange={(event) => {
          const file = event.currentTarget.files?.[0]
          event.currentTarget.value = ''
          if (file) void read(file)
        }}
      />

      {phase.kind === 'choose' ? (
        <section className={cn(surfaceClass, 'flex flex-col gap-3 rounded-xl p-3.5')}>
          <h2 className="type-title">{t('files.import.chooseTitle')}</h2>
          <p className="type-body text-muted-foreground">{t('files.import.chooseText')}</p>
          <p className="type-body">{t('files.import.otherPhone')}</p>
          {phase.problem ? (
            <p role="alert" className="type-body text-danger">
              {t(`files.import.problem.${phase.problem}`, { size: fmt.unit(MAX_BYTES / (1024 * 1024), 'MB') })}
            </p>
          ) : null}
          <Button variant="primary" size="lg" onClick={choose}>
            {t('files.import.choose')}
          </Button>
        </section>
      ) : phase.kind === 'reading' ? (
        <p role="status" className={cn(surfaceClass, 'rounded-xl p-3.5 type-body-strong')}>
          {t('files.import.reading')}
        </p>
      ) : phase.kind === 'running' ? (
        <div role="status" className={cn(surfaceClass, 'flex flex-col gap-2 rounded-xl p-3.5')}>
          <span className="type-body-strong">{t('files.import.running')}</span>
          <ProgressTrack ratio={phase.total > 0 ? phase.done / phase.total : 0} tone="data" />
          <span className="type-caption text-muted-foreground tabular-nums">{t('files.import.progress', { done: phase.done, total: phase.total })}</span>
        </div>
      ) : phase.kind === 'done' ? (
        <section role="status" className={cn(surfaceClass, 'flex flex-col gap-2 rounded-xl p-3.5')}>
          <h2 className="type-title">{t('files.import.done', { count: phase.workouts })}</h2>
          <p className="type-body text-muted-foreground tabular-nums">{t('files.import.sets', { count: phase.sets })}</p>
          <Button variant="primary" size="lg" onClick={() => navigate('/progresi/historiku')}>
            {t('files.import.history')}
          </Button>
        </section>
      ) : (
        <>
          <section className={cn(surfaceClass, 'flex flex-col gap-1 rounded-xl p-3.5 tabular-nums')}>
            <span className="type-caption text-muted-foreground">{t(`files.import.source.${phase.parsed.source}`)}</span>
            <h2 className="type-title">{`${t('files.import.workouts', { count: phase.parsed.workouts.length })} · ${t('files.import.sets', { count: setCount })}`}</h2>
            <p className="type-body text-muted-foreground">
              {t('files.import.range', { from: day(phase.parsed.workouts[0].startedAt), to: day(phase.parsed.workouts.at(-1)!.startedAt) })}
            </p>
            {phase.here > 0 ? <p className="type-body">{t('files.import.here', { count: phase.here })}</p> : null}
            {phase.parsed.skipped > 0 ? <p className="type-caption text-muted-foreground">{t('files.import.skipped', { count: phase.parsed.skipped })}</p> : null}
            {phase.parsed.tooManyReps > 0 ? <p className="type-caption text-muted-foreground">{t('files.import.tooManyReps', { count: phase.parsed.tooManyReps })}</p> : null}
            {phase.parsed.unitUnknown ? (
              <div className="flex flex-col gap-1.5 pt-1.5">
                <span className="type-caption text-muted-foreground">{t('files.import.unit')}</span>
                <Segmented
                  ground="card"
                  label={t('files.import.unit')}
                  options={[
                    { value: 'kg', label: 'kg' },
                    { value: 'lb', label: 'lb' },
                  ]}
                  value={fileUnit}
                  onChange={(next) => {
                    setUnit(next)
                    void open(phase.text, next)
                  }}
                />
              </div>
            ) : null}
          </section>

          {unknown.length > 0 ? (
            <section aria-labelledby="import-unknown" className="flex flex-col gap-1.5">
              <div className="flex flex-col">
                <h2 id="import-unknown" className="type-title">
                  {t('files.import.unknown', { count: unknown.length })}
                </h2>
                <span className="type-caption text-muted-foreground">{t('files.import.unknownText')}</span>
              </div>
              <ul className={cn(surfaceClass, 'flex flex-col rounded-lg')}>
                {unknown.map((match, index) => {
                  const item = choices.get(match.name)
                  return (
                    <li key={match.name} className="flex items-center gap-2.5 border-t border-border px-3.5 py-2 first:border-t-0">
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="type-caption break-words text-muted-foreground tabular-nums">
                          <span lang="en">{match.name}</span>
                          {` · ${t('files.import.sets', { count: match.sets })}`}
                        </span>
                        <span lang={item ? 'en' : undefined} className="type-body-strong break-words">
                          {item ? item.name : t('files.import.own')}
                        </span>
                      </span>
                      <Button variant="outline" aria-label={t('files.import.changeFor', { name: match.name })} onClick={() => openPick(String(index))}>
                        {t('files.import.change')}
                      </Button>
                    </li>
                  )
                })}
              </ul>
            </section>
          ) : null}
          {phase.matches.length > unknown.length ? <p className="type-caption text-muted-foreground">{t('files.import.known', { count: phase.matches.length - unknown.length })}</p> : null}

          {phase.failed ? (
            <p role="alert" className="type-caption text-danger">
              {t('files.import.failed')}
            </p>
          ) : null}
          {fresh > 0 ? (
            <Button variant="primary" size="xl" onClick={() => void start(phase)}>
              {t('files.import.confirm', { count: fresh })}
            </Button>
          ) : (
            <p className="type-body">{t('files.import.nothing')}</p>
          )}
          <Button variant="ghost" size="lg" onClick={choose}>
            {t('files.import.other')}
          </Button>
        </>
      )}

      {imported && phase.kind !== 'running' ? (
        <section aria-labelledby="import-done" className={cn(surfaceClass, 'flex flex-col gap-1.5 rounded-lg p-3.5')}>
          <h2 id="import-done" className="type-body-strong">
            {t('files.import.imported')}
          </h2>
          <p className="type-caption text-muted-foreground tabular-nums">{`${t('files.import.workouts', { count: imported.workouts })} · ${t('files.import.sets', { count: imported.sets })}`}</p>
          <Button variant="outline" size="lg" className="text-danger" onClick={() => openRemove()}>
            {t('files.import.remove')}
          </Button>
        </section>
      ) : null}

      {pick ? (
        <Sheet title={t('files.import.pickTitle')} description={t('files.import.pickText', { name: pick.name })} onClose={() => void closePick()}>
          <Button variant="secondary" size="lg" onClick={() => answer(pick.name, null)}>
            {t('files.import.keepOwn')}
          </Button>
          <LibraryPicker onPick={(exercise) => answer(pick.name, (exercise as ExerciseChoice).item)} />
        </Sheet>
      ) : null}

      {removing !== null && imported ? (
        <RemoveSheet
          summary={imported}
          onClose={() => void closeRemove()}
          onRemove={async () => {
            await removeImport(store)
            await closeRemove()
            // Parapamja e hapur e numëron sërish skedarin.
            if (phase.kind === 'read') await open(phase.text, fileUnit)
            else setPhase({ kind: 'choose' })
          }}
        />
      ) : null}
    </div>
  )
}

function RemoveSheet({ summary, onRemove, onClose }: { summary: { workouts: number; sets: number }; onRemove: () => Promise<void>; onClose: () => void }) {
  const { t } = useI18n()
  const [busy, setBusy] = useState(false)
  return (
    <Sheet
      title={t('files.import.remove')}
      onClose={onClose}
      footer={
        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" size="lg" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            variant="danger"
            size="lg"
            disabled={busy}
            onClick={() => {
              setBusy(true)
              void onRemove()
            }}
          >
            {t('files.import.removeAction')}
          </Button>
        </div>
      }
    >
      <p className="type-body-l tabular-nums">{t('files.import.removeText', { workouts: summary.workouts, sets: summary.sets })}</p>
    </Sheet>
  )
}
