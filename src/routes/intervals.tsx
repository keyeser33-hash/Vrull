import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { useBlocker, useLocation, useNavigate } from 'react-router'
import { ValueStepper } from '@/components/forms/value-stepper'
import { Group, SwitchRow } from '@/components/layout/list-group'
import { BackHeader } from '@/components/layout/page'
import { Sheet } from '@/components/layout/sheet'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icons'
import { surfaceClass } from '@/components/ui/surface'
import { store } from '@/data/app-data'
import {
  INTERVAL_KINDS,
  type IntervalKind,
  logRun,
  readCustomProtocol,
  readLastProtocol,
  readRun,
  readSound,
  saveCustomProtocol,
  writeLastProtocol,
  writeRun,
  writeSound,
} from '@/data/intervals'
import type { MessageKey } from '@/i18n'
import type { Format } from '@/i18n/format'
import { useI18n } from '@/i18n/use-i18n'
import { onAppVisibility } from '@/lib/app-visibility'
import { cn } from '@/lib/cn'
import { intervalSignal, unlockSound } from '@/lib/interval-signals'
import { useKeepAwake } from '@/lib/keep-awake'
import {
  cue,
  DEFAULT_CUSTOM,
  finalMinutes,
  type IntervalProtocol,
  type IntervalRun,
  type IntervalView,
  LIMITS,
  pauseRun,
  type Phase,
  PRESET_IDS,
  PRESETS,
  type ProtocolId,
  resumeRun,
  skipPhase,
  startRun,
  stopRun,
  totalSeconds,
  viewAt,
} from '@/program/intervals'
import { ChoiceChip, EditorFooter } from './builder-parts'
import { parseAmount } from './nutrition-format'
import { clock } from './training-format'

// Intervalet (V235, `/kardio/intervale`): zgjedhja, numërimi në gjithë ekranin dhe fundi që ofron shënimin si kardio.
// Koha vjen nga `program/intervals.ts`; numërimi ruhet në telefon me çdo ndryshim, ndaj dalja nga faqja ose app-i i
// mbyllur e gjejnë te faza e duhur.

const TICK_MS = 200

/** "3 min 50 s", "20 s", "4 min". */
function spoken(fmt: Format, seconds: number) {
  const parts = [seconds >= 60 ? fmt.unit(Math.floor(seconds / 60), 'min') : null, seconds % 60 || seconds === 0 ? fmt.unit(seconds % 60, 's') : null]
  return parts.filter(Boolean).join(' ')
}

export function IntervalsPage() {
  const { t } = useI18n()
  const [run, setRun] = useState<IntervalRun | null>()
  const [selected, setSelected] = useState<ProtocolId>('tabata')
  const [custom, setCustom] = useState<IntervalProtocol>(DEFAULT_CUSTOM)
  const [sound, setSound] = useState(true)

  useEffect(() => {
    let live = true
    void Promise.all([readRun(store), readLastProtocol(store), readCustomProtocol(store), readSound(store)]).then(([saved, last, own, on]) => {
      if (!live) return
      setSelected(last)
      setCustom(own)
      setSound(on)
      // Një numërim i mbyllur pa asgjë për t'u shënuar nuk e zë vendin e zgjedhjes.
      const stale = !!saved && viewAt(saved, Date.now()).done && finalMinutes(saved) < 1
      if (stale) void writeRun(store, null)
      setRun(stale ? null : saved)
    })
    return () => {
      live = false
    }
  }, [])

  const update = useCallback((next: IntervalRun | null) => {
    setRun(next)
    void writeRun(store, next)
  }, [])
  const toggleSound = (on: boolean) => {
    setSound(on)
    void writeSound(store, on)
  }

  if (run === undefined) return <BackHeader back={t('common.back')} title={t('intervals.title')} fallback="/" />
  if (run) return <Running run={run} update={update} sound={sound} />

  const start = () => {
    unlockSound()
    update(startRun(selected, selected === 'custom' ? custom : PRESETS[selected], Date.now()))
    void writeLastProtocol(store, selected)
  }
  const change = (next: IntervalProtocol) => {
    setCustom(next)
    void saveCustomProtocol(store, next)
  }

  return (
    <div className="flex flex-col gap-4">
      <BackHeader back={t('common.back')} title={t('intervals.title')} fallback="/" />
      <div role="radiogroup" aria-label={t('intervals.protocols')} className="flex flex-col gap-2">
        {[...PRESET_IDS, 'custom' as const].map((id) => (
          <ProtocolCard key={id} id={id} protocol={id === 'custom' ? custom : PRESETS[id]} selected={selected === id} onSelect={() => setSelected(id)} />
        ))}
      </div>
      {selected === 'custom' ? <CustomFields value={custom} onChange={change} /> : <p className="type-body text-muted-foreground">{t(`intervals.note.${selected}`)}</p>}
      <Group>
        <SwitchRow label={t('intervals.sound')} detail={t('intervals.sound.hint')} checked={sound} onChange={toggleSound} />
      </Group>
      <EditorFooter>
        <Button variant="primary" size="xl" onClick={start}>
          {t('intervals.start')}
        </Button>
      </EditorFooter>
    </div>
  )
}

function ProtocolCard({ id, protocol, selected, onSelect }: { id: ProtocolId; protocol: IntervalProtocol; selected: boolean; onSelect: () => void }) {
  const { t, fmt } = useI18n()
  const key: MessageKey = protocol.rest === 0 || protocol.rounds === 1 ? 'intervals.detail.noRest' : easyRest(id) ? 'intervals.detail.easy' : 'intervals.detail'
  const detail = t(key, { rounds: protocol.rounds, work: spoken(fmt, protocol.work), rest: spoken(fmt, protocol.rest), total: spoken(fmt, totalSeconds(protocol)) })
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={cn(
        surfaceClass,
        'flex min-h-row w-full items-center gap-3 rounded-lg border-2 px-4 py-2.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground',
        selected ? 'border-foreground' : 'border-transparent',
      )}
    >
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="type-title">{t(`intervals.name.${id}`)}</span>
        <span className="type-caption text-muted-foreground tabular-nums">{detail}</span>
      </span>
      {selected ? <Icon name="zgjedhur" size={20} className="shrink-0" /> : null}
    </button>
  )
}

const FIELDS = ['work', 'rest', 'rounds', 'warmup', 'cooldown'] as const

function CustomFields({ value, onChange }: { value: IntervalProtocol; onChange: (next: IntervalProtocol) => void }) {
  const { t, fmt } = useI18n()
  return (
    <div className="flex flex-col gap-2">
      {FIELDS.map((field) => {
        const { min, max, step } = LIMITS[field]
        // Ngrohja dhe shtruarja shkruhen në minuta, ruhen në sekonda.
        const per = field === 'warmup' || field === 'cooldown' ? 60 : 1
        const set = (next: number) => onChange({ ...value, [field]: Math.min(max, Math.max(min, Math.round(next))) })
        const name = t(`intervals.custom.${field}`)
        return (
          <ValueStepper
            key={field}
            label={name}
            text={fmt.number(value[field] / per, { maxDigits: 1 })}
            unit={field === 'rounds' ? undefined : per === 60 ? 'min' : 's'}
            inputMode="numeric"
            minusLabel={t('intervals.custom.less', { name })}
            plusLabel={t('intervals.custom.more', { name })}
            onMinus={() => set(value[field] - step)}
            onPlus={() => set(value[field] + step)}
            onCommit={(text) => {
              const typed = parseAmount(text)
              if (typed !== null) set(typed * per)
            }}
          />
        )
      })}
    </div>
  )
}

/** Te 4 × 4 dhe 30/30 pushimi është "Lehtë": lëvizje e lehtë, jo ndalim, si te shënimi i tyre. */
const easyRest = (id: ProtocolId) => id === 'fourByFour' || id === 'thirty'

/** Emri i fazës. */
const phaseKey = (run: IntervalRun, phase: Phase): MessageKey => (phase.kind === 'rest' && easyRest(run.id) ? 'intervals.phase.easy' : `intervals.phase.${phase.kind}`)

/** Tingulli dhe dridhja te 3, 2, 1, te çdo ndërrim dhe në fund; hapja e faqes në mes nuk lëshon gjë. */
function useCues(view: IntervalView, sound: boolean) {
  const last = useRef<{ phase: number | 'done'; count: number | null }>(null)
  const now = cue(view)
  const key = now ? `${now.phase}:${now.count}` : null
  useEffect(() => {
    if (!now) return
    const before = last.current
    last.current = now
    if (!before) return
    if (now.count !== null) intervalSignal('count', sound)
    else if (now.phase !== before.phase) intervalSignal(now.phase === 'done' ? 'done' : view.phase?.kind === 'work' ? 'go' : 'change', sound)
    // Vetëm kur ndryshon sinjali.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
}

function Running({ run, update, sound }: { run: IntervalRun; update: (next: IntervalRun | null) => void; sound: boolean }) {
  const { t, fmt } = useI18n()
  const navigate = useNavigate()
  const { key } = useLocation()
  // Faqja e parë në histori (pas një rifreskimi) nuk ka ku të kthehet.
  const [first] = useState(key === 'default')
  const titleId = useId()
  const [now, setNow] = useState(() => Date.now())
  const view = viewAt(run, now)
  const ticking = !view.done && !view.paused

  useEffect(() => {
    if (!ticking) return
    const id = window.setInterval(() => setNow(Date.now()), TICK_MS)
    return () => window.clearInterval(id)
  }, [ticking])
  useEffect(() => onAppVisibility((visible) => visible && setNow(Date.now())), [])
  useKeepAwake(ticking)
  useCues(view, sound)

  const act = (change: (value: IntervalRun, at: number) => IntervalRun) => {
    const at = Date.now()
    setNow(at)
    update(change(run, at))
  }
  const back = () => (first ? navigate('/', { replace: true }) : navigate(-1))

  // Mbrapa dhe çdo dalje nga faqja sa numërimi s'ka mbaruar: pyetet më parë.
  const blocker = useBlocker(useCallback(({ currentLocation, nextLocation }) => !view.done && currentLocation.pathname !== nextLocation.pathname, [view.done]))
  const asked = useRef<typeof blocker>(null)
  useEffect(() => {
    if (blocker.state !== 'blocked') {
      asked.current = null
      return
    }
    // Mbrapa përsëri, me fletën hapur: e mbyll atë.
    if (asked.current && asked.current !== blocker) blocker.reset()
    else asked.current = blocker
  }, [blocker])
  // Mbaroi ndërsa pyetej: fleta nuk ka më kuptim.
  useEffect(() => {
    if (view.done && blocker.state === 'blocked') blocker.reset()
  }, [view.done, blocker])

  if (view.done) return <Done run={run} stopped={view.stopped} update={update} leave={back} />

  const { phase, next } = view
  if (!phase) return null
  const work = phase.kind === 'work'
  const rest = phase.kind === 'rest'
  const word = t(phaseKey(run, phase))
  return (
    <div className="fixed inset-0 z-30 flex flex-col bg-background pt-[var(--safe-top)] pb-[var(--safe-bottom)] text-foreground">
      <div className="mx-auto flex min-h-0 w-full max-w-[480px] flex-1 flex-col">
        <header className="grid h-14 shrink-0 grid-cols-[44px_minmax(0,1fr)_44px] items-center px-2">
          <Button variant="ghost" size="icon" aria-label={t('intervals.close')} className="rounded-pill" onClick={back}>
            <Icon name="mbyll-vrull" size={22} />
          </Button>
          <h1 id={titleId} className="truncate text-center type-body-strong">
            {t(`intervals.name.${run.id}`)}
          </h1>
        </header>
        <p role="status" className="sr-only">
          {[word, view.paused ? t('intervals.paused') : null, phase.round ? t('intervals.round', { current: phase.round, total: run.protocol.rounds }) : null].filter(Boolean).join(', ')}
        </p>
        <main aria-labelledby={titleId} className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4 overflow-y-auto px-4 text-center">
          {/* Faza lexohet nga larg me fjalë, me formë (e mbushur puna, me kontur pushimi) dhe me ngjyrë. */}
          <p
            data-phase={phase.kind}
            className={cn(
              'w-full rounded-xl border-4 py-4 type-display-l',
              work ? 'border-foreground bg-foreground text-background' : rest ? 'border-success text-success' : 'border-subtle text-muted-foreground',
            )}
          >
            {word}
          </p>
          <span role="timer" aria-label={t('intervals.left', { count: view.left })} className={cn('type-display-hero', work ? 'text-ember-text' : rest ? 'text-success' : 'text-foreground')}>
            {view.left >= 60 ? clock(view.left) : view.left}
          </span>
          <div aria-hidden className="h-2 w-full shrink-0 overflow-hidden rounded-pill bg-track">
            <div className={cn('h-full rounded-pill', work ? 'bg-foreground' : rest ? 'bg-success' : 'bg-muted-foreground')} style={{ width: `${view.ratio * 100}%` }} />
          </div>
          {view.paused ? <p className="type-title">{t('intervals.paused')}</p> : null}
          {phase.round ? <p className="type-display-s tabular-nums">{t('intervals.round', { current: phase.round, total: run.protocol.rounds })}</p> : null}
          <p className="type-body-l text-muted-foreground tabular-nums">
            {next ? t('intervals.next', { phase: t(phaseKey(run, next)), time: spoken(fmt, next.seconds) }) : t('intervals.last')}
          </p>
          <p className="type-caption text-muted-foreground tabular-nums">{t('intervals.remaining', { time: clock(view.totalLeft) })}</p>
        </main>
        <div className="grid shrink-0 grid-cols-2 gap-2 px-4 pt-2.5 pb-5">
          <Button
            variant={view.paused ? 'primary' : 'secondary'}
            ground="page"
            size="xl"
            className="px-2"
            onClick={() => {
              unlockSound()
              act(view.paused ? resumeRun : pauseRun)
            }}
          >
            <Icon name={view.paused ? 'luaj' : 'pauze'} size={20} />
            {t(view.paused ? 'intervals.resume' : 'intervals.pause')}
          </Button>
          <Button variant="secondary" ground="page" size="xl" className="px-2" onClick={() => act(skipPhase)}>
            {t('intervals.skip')}
          </Button>
        </div>
      </div>
      {blocker.state === 'blocked' ? (
        <Sheet
          title={t('intervals.leave.title')}
          onClose={() => blocker.reset()}
          footer={
            <div className="flex flex-col gap-2">
              <Button
                variant="primary"
                size="lg"
                className="w-full"
                onClick={() => {
                  blocker.reset()
                  // I ndalur me "Pauzë": "Vazhdo" e nis, jo vetëm e mbyll fletën (V262e).
                  if (view.paused) {
                    unlockSound()
                    act(resumeRun)
                  }
                }}
              >
                {t('intervals.resume')}
              </Button>
              <Button
                variant="secondary"
                size="lg"
                className="w-full"
                onClick={() => {
                  blocker.reset()
                  act(stopRun)
                }}
              >
                {t('intervals.leave.stop')}
              </Button>
              <Button variant="ghost" size="lg" className="w-full" onClick={() => blocker.proceed()}>
                {t(view.paused ? 'intervals.leave.goPaused' : 'intervals.leave.go')}
              </Button>
            </div>
          }
        >
          <p className="type-body">{t(view.paused ? 'intervals.leave.pausedText' : 'intervals.leave.text')}</p>
        </Sheet>
      ) : null}
    </div>
  )
}

function Done({ run, stopped, update, leave }: { run: IntervalRun; stopped: boolean; update: (next: IntervalRun | null) => void; leave: () => void }) {
  const { t } = useI18n()
  const [kind, setKind] = useState<IntervalKind>('run')
  const [busy, setBusy] = useState(false)
  const minutes = finalMinutes(run)
  const log = async () => {
    setBusy(true)
    try {
      await logRun(store, run, kind)
      // Pastrohet vetëm pas shkrimit; faqja mbyllet me të.
      await writeRun(store, null)
      leave()
    } catch {
      setBusy(false)
    }
  }
  return (
    <div className="flex flex-col gap-4">
      <BackHeader back={t('common.back')} title={t(stopped ? 'intervals.done.stopped' : 'intervals.done.title')} subtitle={t(`intervals.name.${run.id}`)} fallback="/" />
      {minutes > 0 ? (
        <>
          <p className="type-display-l tabular-nums">{t('intervals.done.minutes', { minutes })}</p>
          <p className="type-label text-muted-foreground">{t('intervals.done.kind')}</p>
          <div role="radiogroup" aria-label={t('intervals.done.kind')} className="grid grid-cols-2 gap-2">
            {INTERVAL_KINDS.map((item) => (
              <ChoiceChip key={item} selected={kind === item} onClick={() => setKind(item)}>
                {t(`cardio.kind.${item}`)}
              </ChoiceChip>
            ))}
          </div>
          <EditorFooter>
            <Button variant="primary" size="xl" disabled={busy} onClick={() => void log()}>
              {t('intervals.done.log')}
            </Button>
            <Button variant="ghost" size="lg" disabled={busy} onClick={() => update(null)}>
              {t('intervals.done.discard')}
            </Button>
          </EditorFooter>
        </>
      ) : (
        <>
          <p className="type-body-l">{t('intervals.done.none')}</p>
          <EditorFooter>
            <Button variant="primary" size="xl" onClick={() => update(null)}>
              {t('intervals.done.close')}
            </Button>
          </EditorFooter>
        </>
      )}
    </div>
  )
}
