import { type PointerEvent, type ReactNode, useEffect, useId, useMemo, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router'
import { BarbellSide } from '@/components/session/barbell'
import { Button } from '@/components/ui/button'
import { ExerciseVideoSheet } from '@/components/ui/exercise-video'
import { ExerciseMotion } from '@/components/ui/exercise-motion'
import { Icon } from '@/components/ui/icons'
import { RirPicker } from '@/components/ui/rir-picker'
import { StatTile } from '@/components/ui/stat-tile'
import { Stepper } from '@/components/ui/stepper'
import { surfaceClass } from '@/components/ui/surface'
import { applyAdaptation, clearAdaptation } from '@/data/adapt'
import { store, useLocalQuery } from '@/data/app-data'
import { exerciseBar } from '@/data/exercise-bar'
import { addTodayExercise, changeSets, removeTodayExercise } from '@/data/extra-work'
import { readGym } from '@/data/gym'
import { MAX_REPS } from '@/data/history'
import { workoutKey } from '@/data/lighter-day'
import { restoreSlot } from '@/data/session-adapt'
import { skippedSegments, skipSegment } from '@/data/session-skips'
import { dropToday, moveLater } from '@/data/session-order'
import { addFreeExercise, discardFreeSession, moveFreeExercise, removeFreeExercise, removeFreeSet, sessionSnapshot, sessionWeights, setFreeSets } from '@/data/free-session'
import { cancelWorkout, type ExerciseRecord, finishWorkout, saveSet, type SetRecord, undoSet, trainingHistory, type TrainingHistory, type TrainingSnapshot } from '@/data/training'
import type { WorkoutWeight } from '@/data/week-weights'
import { readScreenOn } from '@/data/screen-on'
import type { I18n } from '@/i18n'
import { useI18n } from '@/i18n/use-i18n'
import { dropWeight, type HistorySet, type Reference, reference, type WeightBasis } from '@/program/loads'
import { pageFoot } from '@/lib/page-foot'
import { formatWeight, formatWeightNumber, roundToStep, stepKg, stepWeight, useWeightUnit, weightStep } from '@/lib/weight-unit'
import { chosenVideo } from '@/program/exercise-videos'
import { tempoOf } from '@/program/motion'
import { slotTracking } from '@/program/engine'
import { lastInSlot, pendingSegment, segmentDefaults, setDefaults, type SetValues, soleSet } from '@/program/next-set'
import { type Adjusted, adjustedWeight, firstTime, perDumbbell, type StartWeight } from '@/program/start-weight'
import { platesPerSide } from '@/program/plates'
import { WARMUP_MIN_KG, warmupDue, warmupSets, type WorkedSet } from '@/program/warmup'
import { type SetRow, setTable } from '@/program/set-table'
import { type RecordHint, recordHint, sessionBests, sessionSetRecords, sessionWeightRecords, setRecord, type SetRecordResult, type WeightRecord } from '@/progress/records'
import { groupNext, restAfterSet, type SessionProgress, sessionProgress } from '@/program/session-progress'
import { supersetPlaces } from '@/program/supersets'
import type { PlannedSlot, SessionPlan, Target, Technique, Tracking } from '@/program/types'
import { cn } from '@/lib/cn'
import { restFinishedInApp } from '@/lib/rest-alarm'
import { openedAt, openedSet, sessionView } from '@/lib/session-notification'
import { useRestTimer } from '@/lib/use-rest-timer'
import { HeartRateLine } from '@/watch/heart-line'
import { CueList } from './exercise-guide'
import { takesAnother, techniqueSet, videoSetNumber } from '@/program/extra-work'
import { freeSlotId } from '@/program/free-workout'
import type { LibraryExercise } from '@/program/library'
import { type Hold, holdAt, holdKey, holds } from '@/program/hold-clock'
import { ExerciseMusclesSheet } from './exercise-muscles'
import { ExerciseNoteSheet, NoteLine } from './exercise-note'
import { FormVideoScreen, type FormVideoTarget } from './form-video'
import { type BeatContext, BodyBeatScreen, MusicButton, MusicConnectScreen, TapSheet } from './music'
import { useSessionBeat } from './music-beat'
import { editable, elapsedText, loadText, previousText, rangeText, referenceLabel, setsByExercise, setValue, spokenDuration, targetShort, targetText } from './session-format'
import { startNote } from './session-start'
import { type BannerRecord, RecordBanner } from './session-banner'
import { countdownBeat, recordPulse, savePulse, useRestCountdown } from './session-motion'
import { BarSheet } from './session-bar-sheet'
import { AnotherSetButton, ExtraSetCount } from './session-extra'
import { AddExerciseSheet, FreeEmpty, FreeSetCount } from './session-free'
import { SessionGuide } from './session-guide'
import { RhythmDial } from './session-rhythm'
import { useRhythm } from './session-rhythm-hook'
import { KeepSwapRow } from './swap-rows'
import { HoldButtons, HoldDial } from './session-hold'
import { useHold } from './session-hold-hook'
import { RestFactCard } from './learn-cards'
import { useSessionGuide } from './session-guide-hook'
import { type KeypadChip, KeypadSheet } from './session-keypad'
import { SessionLighter } from './session-lighter'
import { SessionLoading } from './session-loading'
import { useScrollTop } from './session-scroll'
import { WeightRecordLine } from './session-weight-record'
import { setDrafts } from '@/lib/set-draft'
import { useKeepAwake } from '@/lib/keep-awake'
import { type LocalChange, setKey, settled, useTapGuard, withLocal } from './session-local'
import { AdaptSheet } from './adapt-sheet'
import { ChangeExerciseSheet, ExerciseListSheet, SwapBadge } from './session-sheets'
import { ActiveNote, SetTable } from './session-table'
import { UndoToast } from './session-undo'
import { WarmupRow, WarmupSheet } from './session-warmup'
import { useWarmupMarks } from './session-warmup-marks'
import { WarmupFlowRow } from './warmup-flow-row'
import { EditSetSheet } from './set-edit-sheet'
import { clock } from './training-format'

// Seanca e stërvitjes në Vrull (V2-E1-07; 0.23, SPEC §0.3c; seanca e re 0.41, V58, §0.3g; bordet "0.41 ·
// Seanca e re"): një ushtrim në ekran, me lëvizjen dhe 3 sinjalet e udhëzuesit, pastaj tabelën e seteve me
// rreshtin aktiv të madh (stepper-i, "Herën e kaluar", pragu i rekordit) dhe "Ruaj setin" si veprimin e vetëm
// me prush. Seti del në prekje me "Zhbëj" (6 s), para bazës; çdo set i çdo ushtrimi preket dhe ndryshohet;
// rrëshqitja anash dhe lista hapin edhe ushtrimet e bëra. Pushimi ka unazën dhe tabelën e ushtrimit, ose
// lëvizjen e ushtrimit të ri; banderola e rekordit zbret mbi të. "Kontrollo setet" vjen para "Mbyll
// stërvitjen". Seti i fundit me rest-pause ose drop set ka segmentin e vet. Muzika është ikonë te kreu.
// Pa tab-bar, jashtë kornizës.

/** Një lexim i vetëm, që seti i ruajtur dhe historia të jenë gjithnjë në të njëjtën gjendje. */
async function sessionData() {
  const [snapshot, history] = await Promise.all([sessionSnapshot(store), trainingHistory(store)])
  // Kapërcimet vijnë me të njëjtin lexim, që segmenti i kapërcyer të mos dalë as për një çast (V217).
  const skipped = snapshot?.session ? await skippedSegments(store, snapshot.session.id) : []
  return { snapshot, history, skipped }
}

/**
 * Pesha e javës e çdo sloti të seancës (`workoutWeights`, e njëjtë me Sot dhe Programin; te stërvitja e lirë ajo e
 * herës së fundit, V231). Lexim më vete, që ruajtja e një seti të mos presë llogarinë e gjithë javës.
 */
async function slotWeights(): Promise<Map<string, WorkoutWeight>> {
  const snapshot = await sessionSnapshot(store)
  return snapshot?.session ? sessionWeights(store, snapshot) : new Map()
}

export function SessionPage() {
  const data = useLocalQuery(sessionData, [])
  const weights = useLocalQuery(slotWeights, [])
  // Pas "Mbyll stërvitjen" seanca nuk është më e hapur: ekrani kalon te mbyllja, jo te Sot. E lira pa sete hiqet (V231)
  // dhe ekrani kthehet te Programi. Poshtë saj mund të jetë e hapur një e programit pa sete: ajo s'e zë vendin e mbylljes.
  const [closing, setClosing] = useState<{ id: string; to: string } | null>(null)
  const navigate = useNavigate()
  if (data === undefined) return <SessionLoading onBack={() => navigate('/', { replace: true })} />
  const { snapshot, history, skipped } = data
  if (!snapshot?.session || (closing && closing.id !== snapshot.session.id)) return <Navigate to={closing?.to ?? '/'} replace />
  // Peshat e javës mund të vijnë pas ekranit: vetëm pesha e setit të parë dhe "Ruaj setin" i presin (V217).
  return <ActiveSession snapshot={snapshot} session={snapshot.session} history={history} skipped={skipped} weights={weights} onClosing={(id, to = `/seanca/mbyllja/${id}`) => setClosing({ id, to })} />
}

type OpenSession = NonNullable<TrainingSnapshot['session']>

/** Seti i fundit me rest-pause ose drop set, që pret segmentin e tij. */
interface SegmentStep {
  set: SetRecord
  slot: PlannedSlot
}

function useNow(intervalMs: number) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs)
    return () => window.clearInterval(id)
  }, [intervalMs])
  return now
}

/** Sloti i kronometrit të ruajtur (V211), kur seti i tij është ende ai që vjen. */
function heldSlot(plan: SessionPlan, session: OpenSession): string | null {
  const hold = holds.read(session.id)
  const slot = hold ? plan.slots.find((entry) => entry.slotId === hold.slotId) : undefined
  if (!hold || !slot) return null
  const done = session.sets.filter((set) => set.slotId === slot.slotId).length
  return hold.key === holdKey(slot.slotId, done + 1, slot.exerciseId) ? slot.slotId : null
}

/** Seti i sapo ruajtur si set i historisë, para se leximi i ri ta sjellë. */
function asHistory(set: SetRecord, plan: SessionPlan, sessionId: string): HistorySet {
  return {
    id: set.id,
    exerciseId: set.exerciseId,
    sessionId,
    run: plan.run,
    blockPosition: plan.blockPosition,
    blockName: plan.blockName,
    blockWeeks: plan.blockWeeks,
    week: plan.week,
    setNumber: set.setNumber,
    weightKg: set.weightKg,
    reps: set.reps,
    seconds: set.seconds,
    rir: set.rir,
    isWarmup: false,
    loggedAt: set.loggedAt,
  }
}

/** Koha e një seti të ri: tani, ose një milisekondë pas setit të fundit kur ai vjen më vonë. */
function after(last: string | undefined): string {
  const now = Date.now()
  const previous = last ? Date.parse(last) : Number.NaN
  return new Date(Number.isFinite(previous) && previous >= now ? previous + 1 : now).toISOString()
}

/** Historia me ndryshimet lokale të seancës: setet e zhbëra hiqen, ato të ruajtura në prekje shtohen. */
function liveHistory(sets: HistorySet[], changes: readonly LocalChange[], plan: SessionPlan, sessionId: string): HistorySet[] {
  if (changes.length === 0) return sets
  const touched = new Set(
    changes.flatMap((change) => {
      const slotId = change.key.slice(0, change.key.lastIndexOf(':'))
      const slot = plan.slots.find((entry) => entry.slotId === slotId)
      return slot ? [`${slot.exerciseId}:${change.key.slice(change.key.lastIndexOf(':') + 1)}`] : []
    }),
  )
  const kept = sets.filter((set) => !(set.sessionId === sessionId && touched.has(`${set.exerciseId}:${set.setNumber}`)))
  const added = changes.flatMap((change) => (change.set ? [asHistory(change.set, plan, sessionId)] : []))
  return [...kept, ...added].sort((a, b) => a.loggedAt.localeCompare(b.loggedAt))
}

/** Seti që ruan "Ruaj setin": sloti, numri, teknika e setit dhe segmenti që pret, kur është ai. */
interface Step {
  slot: PlannedSlot
  setNumber: number
  technique: Technique
  segment: SegmentStep | null
}

/** "Zhbëj" për setin e sapo ruajtur (6 s): çelësi, teksti dhe shkrimi që duhet pritur para heqjes. */
interface UndoEntry {
  key: string
  token: number
  slotId: string
  setId: string
  setNumber: number
  segment: boolean
  /** Seti para segmentit, që "Zhbëj" e kthen pa të. */
  base: SetRecord | null
  text: string
  /** Vlerat e ruajtura: pas "Zhbëj" seti hapet me to, që të ndreqet dhe të ruhet përsëri. */
  values: SetValues
  /** Kronometri i ndalur i setit me kohë, që "Zhbëj" e kthen. */
  hold: Hold | null
  done: Promise<SetRecord>
}

function ActiveSession({
  snapshot,
  session,
  history,
  skipped,
  weights,
  onClosing,
}: {
  snapshot: TrainingSnapshot
  session: OpenSession
  history: TrainingHistory
  /** Setet me segment të kapërcyer, nga telefoni. */
  skipped: string[]
  /** Undefined sa lexohen. */
  weights: Map<string, WorkoutWeight> | undefined
  onClosing: (sessionId: string, to?: string) => void
}) {
  const texts = useI18n()
  const { t } = texts
  const navigate = useNavigate()
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  // Një kronometër i nisur (V211) e hap seancën te ushtrimi i tij, edhe pas rinisjes së app-it.
  const [selected, setSelected] = useState<string | null>(() => heldSlot(snapshot.plan, session))
  // Segmentet e kapërcyera në prekje, para leximit; të ruajtura te telefoni (`session-skips.ts`, V217).
  const [justSkipped, setJustSkipped] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  // Banderola e rekordit (0.23): seti i sapo ruajtur që dha rekord, deri sa banderola të ikë.
  const [banner, setBanner] = useState<BannerRecord | null>(null)
  const rest = useRestTimer(session.id, () => void restFinishedInApp())
  // Ekrani i ndezur sa kohë seanca është në ekran, kur përdoruesi e ndezi (V247). Flamuri i dritares nuk vlen në sfond.
  useKeepAwake(useLocalQuery(() => readScreenOn(store), []) === true)
  // "Ndrysho" te njoftimi i seancës (V2-E1-08): ushtrimi i setit dhe vlerat e zgjedhura atje.
  // Vlen vetëm hapja e re: një fletë te adresa ose zgjedhja nga lista e lënë gjendjen e njoftimit te historia, dhe
  // "mbrapa" e kthen, por seti i nisur nuk rifillon.
  const incoming = openedAt(snapshot.plan.slots, openedSet(location.state))
  const [opened, setOpened] = useState<typeof incoming>(null)
  if (incoming && incoming.id !== opened?.id) {
    setOpened(incoming)
    setSelected(incoming.slotId)
  }
  // "Ruaj setin" dhe "Zhbëj" duken në prekje, para bazës (V58; docs/MESIMET.md): ndryshimet lokale mbi
  // leximin largohen kur shkrimi mbaron dhe leximi i tregon. Shkrimet shkojnë një nga një, që "Zhbëj" të
  // heqë setin pasi është shkruar dhe një set i ri me të njëjtin numër të vijë pas heqjes.
  const [changes, setChanges] = useState<LocalChange[]>([])
  const sets = useMemo(() => withLocal(session.sets, changes), [session.sets, changes])
  useEffect(() => {
    setChanges((current) => {
      const next = settled(session.sets, current)
      return next.length === current.length ? current : next
    })
  }, [session.sets, changes])
  const writes = useRef<Promise<unknown>>(Promise.resolve())
  const tokens = useRef(0)
  const enqueue = <T,>(task: () => Promise<T>): Promise<T> => {
    const run = writes.current.then(task)
    writes.current = run.catch(() => undefined)
    return run
  }
  /** Një ndryshim lokal i setit; shkrimi e shënon të shkruar, ose e heq kur dështon. */
  function local(key: string, set: SetRecord | null, write: Promise<unknown>): number {
    const token = ++tokens.current
    setChanges((current) => [...current.filter((entry) => entry.key !== key), { key, set, written: false, token }])
    write.then(
      () => setChanges((current) => current.map((entry) => (entry.token === token ? { ...entry, written: true } : entry))),
      () => {
        setChanges((current) => current.filter((entry) => entry.token !== token))
        setUndo((entry) => (entry?.token === token ? null : entry))
      },
    )
    return token
  }
  const [undo, setUndo] = useState<UndoEntry | null>(null)
  // Pas "Zhbëj": vlerat e setit të zhbërë, për setin që hapet përsëri (çelësi me `:segment` për segmentin).
  const [restored, setRestored] = useState<{ key: string; values: SetValues } | null>(null)

  const now = useNow(1000)
  const { plan, exercises } = snapshot
  const progress = sessionProgress(plan, sets, selected)
  // "Edhe një set" (V241b): derisa plani të ketë rreshtin e ri, ekrani mbetet ku është; pastaj hapet ushtrimi i tij.
  const [another, setAnother] = useState<{ slotId: string; sets: number } | null>(null)
  if (another && plan.slots.some((entry) => entry.slotId === another.slotId && entry.sets > another.sets)) {
    setAnother(null)
    setSelected(another.slotId)
  }
  // Rekordi i çdo seti në kohën e vet (§6: e1RM-ja, ose pesha më e madhe për ato përsëritje): tabela,
  // pushimi dhe fleta e ndryshimit; seti 1 mbetet rekord edhe kur seti 2 e kalon.
  // Historia me setet që leximi s'i ka ende (ose i ka ende pas "Zhbëj"): rekordet, pragu dhe lista e
  // ndjekin setin në prekje, si tabela.
  const live = useMemo(() => liveHistory(history.sets, changes, snapshot.plan, session.id), [history.sets, changes, snapshot.plan, session.id])
  const records = useMemo(() => sessionSetRecords(live, session.id), [live, session.id])
  const elapsed = (now - Date.parse(session.startedAt)) / 1000

  const lastSet = sets.at(-1) ?? null
  const lastSlot = lastSet ? plan.slots.find((entry) => entry.slotId === lastSet.slotId) : undefined
  // Segmenti pret edhe kur ekrani e ka të zgjedhur ushtrimin e tij (grupi, ose lista), jo kur je te një tjetër.
  const waiting = pendingSegment(plan, sets)
  const segmentDue = waiting && (!selected || selected === waiting.slot.slotId) ? waiting : null
  const isSkipped = (setId: string) => skipped.includes(setId) || justSkipped.includes(setId)
  const dismissed = segmentDue && isSkipped(segmentDue.set.id) ? segmentDue.set.id : null
  const segment: SegmentStep | null = segmentDue && !dismissed ? segmentDue : null
  // Njoftimi tregon të njëjtin ushtrim si ekrani; pa ekran, radhën e programit.
  useEffect(() => sessionView.set({ sessionId: session.id, selected, dismissedSegment: dismissed }), [session.id, selected, dismissed])
  useEffect(() => () => sessionView.set(null), [])
  // Rrëshqitja dhe lista hapin edhe një ushtrim të bërë: setet e tij shihen dhe ndryshohen (V58).
  const selectedIndex = selected ? plan.slots.findIndex((entry) => entry.slotId === selected) : -1
  // Segmenti që pret nuk është "i bërë", edhe kur ushtrimi i tij zgjidhet nga lista.
  const viewing = !segment && selectedIndex >= 0 && progress.slots[selectedIndex].done >= progress.slots[selectedIndex].slot.sets ? selectedIndex : null
  const shownIndex = segment ? plan.slots.findIndex((entry) => entry.slotId === segment.slot.slotId) : (viewing ?? progress.current)
  const current = shownIndex === null ? null : progress.slots[shownIndex]
  const slot = current?.slot ?? null
  const exercise = slot ? exercises[slot.exerciseId] : undefined
  const position = snapshot.free && plan.slots.length === 0 ? t('free.position', { elapsed: elapsedText(elapsed) }) : t('session.position', { exercise: (shownIndex ?? plan.slots.length - 1) + 1, exercises: plan.slots.length, elapsed: elapsedText(elapsed) })
  // Seti në ekran; gjatë pushimit, seti që vjen. Videoja e formës regjistrohet për të (V2-E1-13).
  const setNumber = current ? (segment ? segment.set.setNumber : Math.min(current.done + 1, current.slot.sets)) : 0
  const videoTarget: FormVideoTarget | null =
    slot && exercise ? { exerciseId: slot.exerciseId, exerciseName: exercise.name, sessionId: session.id, setNumber: videoSetNumber(sets, slot, setNumber) } : null

  // Muzika "Trupi në ritëm" (V2-E1-12): ikona te kreu (0.23), ekrani i plotë dhe lidhja, mbi seancën.
  const beat = useSessionBeat({ slots: plan.slots, exercises, phase: rest.running ? 'rest' : 'set' })
  // Kreu i ekranit të plotë: seti në ekran; gjatë pushimit dhe pas setit të fundit, seti i ruajtur.
  const beatContext: BeatContext | null =
    slot && !rest.running
      ? { exercise: exercise?.name ?? '', set: setNumber, sets: slot.sets }
      : lastSet
        ? { exercise: exercises[lastSet.exerciseId]?.name ?? '', set: lastSet.setNumber, sets: lastSlot?.sets ?? lastSet.setNumber }
        : null
  const openSheet = (name: 'lista' | 'muskujt' | 'video' | 'videoja' | 'ritmi' | 'lidh-muziken') => setParams({ [name]: '1' })
  // Lëvizja dhe sinjalet: të hapura te seti i parë i ushtrimit, të palosura pas tij, derisa përdoruesi të zgjedhë.
  const [foldedSlots, setFoldedSlots] = useState<Record<string, boolean>>({})
  const demo = exercise ? chosenVideo(exercise, exercise.videoUrl) : null
  const closeSheet = () => navigate(-1)
  /** Kalimi te një ushtrim me dorë: kronometri i një tjetri fshihet (V211). */
  const pick = (slotId: string) => {
    holds.moveTo(session.id, slotId)
    setSelected(slotId)
  }
  const openNote = (exerciseId: string) => setParams({ shenimi: exerciseId })
  const noted = exercises[params.get('shenimi') ?? '']
  // "Ndrysho" (V197): sloti i rreshtit vjen te adresa, jo ushtrimi i ekranit poshtë. Një ushtrim me të
  // gjitha setet e bëra nuk ndërrohet, që setet e tij të mos marrin emrin e një tjetri.
  const changing = progress.slots.find((entry) => entry.slot.slotId === params.get('ndrysho') && entry.done < entry.slot.sets)?.slot
  /** "Anulo stërvitjen" (V251b): seanca pa asnjë set lihet, stërvitja mbetet e radhës. */
  const cancel = () => {
    setBusy(true)
    rest.skip()
    holds.clear(session.id)
    onClosing(session.id, '/')
    void enqueue(() => cancelWorkout(store, session.id))
  }
  const finish = () => {
    // Pa asnjë set nuk mbyllet si e bërë: e lira hiqet, ajo e programit anulohet.
    if (sets.length === 0) return snapshot.free ? discard() : cancel()
    setBusy(true)
    rest.skip()
    holds.clear(session.id)
    onClosing(session.id)
    void enqueue(() => finishWorkout(store, session.id))
  }
  const extraKey = { sessionId: session.id, workout: workoutKey(snapshot.pointer) }
  const orderChange = (slotId: string) => ({ ...extraKey, slotId })
  /** "Më vonë" dhe "Jo sot" (V171): fleta mbyllet dhe ekrani kalon te ushtrimi tjetër; pushimi vazhdon. */
  const reorder = (task: () => Promise<unknown>) => {
    holds.clear(session.id)
    setSelected(null)
    closeSheet()
    void enqueue(task)
  }
  // Stërvitja e lirë (V231): ushtrimet dhe setet e saj ndryshohen gjatë seancës, me të njëjtën radhë shkrimesh.
  const toList = params.get('shto') === 'lista'
  const openPicker = (from: '1' | 'lista') => setParams({ shto: from }, { replace: from === 'lista' })
  const addExercise = (item: LibraryExercise) => {
    // Nga lista kthehet te ajo, ku ushtrimi i ri duket në fund.
    if (toList) setParams({ lista: '1' }, { replace: true })
    else closeSheet()
    void enqueue(async () => (snapshot.free ? freeSlotId(await addFreeExercise(store, session.id, item)) : addTodayExercise(store, extraKey, item))).then((slotId) => {
      // Një ushtrim që është tashmë te seanca hapet, që t'i shtohet një set.
      if (plan.slots.some((entry) => entry.slotId === slotId)) pick(slotId)
    })
  }
  const removeExercise = (exerciseId: string) => {
    const slotId = freeSlotId(exerciseId)
    if (holds.read(session.id)?.slotId === slotId) holds.clear(session.id)
    setSelected((current) => (current === slotId ? null : current))
    setUndo((entry) => (entry?.slotId === slotId ? null : entry))
    void enqueue(() => (snapshot.free ? removeFreeExercise(store, session.id, exerciseId) : removeTodayExercise(store, extraKey, exerciseId)))
  }
  /** "Edhe një set" ose heqja e një rreshti bosh (V241b); ushtrimi hapet kur plani e ka rreshtin (`another`). */
  const changeSetsOf = ({ slot: at, done }: { slot: PlannedSlot; done: number }, change: 1 | -1) => {
    if (change === 1) {
      holds.moveTo(session.id, at.slotId)
      setAnother({ slotId: at.slotId, sets: at.sets })
    }
    void enqueue(() => (snapshot.free ? setFreeSets(store, session.id, at.exerciseId, at.sets + change) : changeSets(store, extraKey, at, done, change)))
  }
  /** "Fshi setin" te fleta e një seti: fleta mbyllet, pastaj hiqet; numrat e atyre pas tij ndryshojnë. */
  const removeSet = async (set: SetRecord) => {
    closeSheet()
    holds.clear(session.id)
    setUndo((entry) => (entry?.slotId === set.slotId ? null : entry))
    setBanner((entry) => (entry?.id === set.id ? null : entry))
    await enqueue(() => removeFreeSet(store, set.id))
  }
  const discard = () => {
    setBusy(true)
    rest.skip()
    holds.clear(session.id)
    onClosing(session.id, '/programi')
    void enqueue(() => discardFreeSession(store, session.id))
  }
  /**
   * Pesha e javës e slotit, vetëm kur është e të njëjtit ushtrim: pas një ndërrimi ose "Përshtate" leximi
   * i peshave vjen më vonë, dhe pesha e ushtrimit të mëparshëm nuk del kurrë për të riun (V197).
   */
  const weekOf = (target: PlannedSlot) => {
    const row = weights?.get(target.slotId)
    return row?.exerciseId === target.exerciseId ? row : undefined
  }
  /** Pesha e ushtrimit në këtë seancë: e setit të fundit, ose pesha e javës për setin e parë. */
  const weightOf = (target: PlannedSlot) => {
    const inSession = lastInSlot(sets, target)
    return inSession ? inSession.weightKg : (weekOf(target)?.weightKg ?? null)
  }
  // Pushimi pas setit: pushimi i slotit, ose 0 kur raundi i grupit vazhdon pa pushim ose seanca mbaroi (V110).
  const places = supersetPlaces(plan.slots, (entry) => entry.slotId)
  function startRest(after: PlannedSlot, afterSets: { slotId: string | null }[]) {
    const seconds = restAfterSet(plan, afterSets, after)
    if (seconds > 0) rest.start(seconds)
  }
  /** Ushtrimi tjetër ose i mëparshmi (rrëshqitja anash), edhe kur është bërë. */
  const go = (index: number) => {
    const target = plan.slots[Math.min(plan.slots.length - 1, Math.max(0, index))]
    if (target) pick(target.slotId)
  }

  // "Ndrysho setin": prekja e një seti të ruajtur të çdo ushtrimi te tabela; fleta e historikut.
  const editId = params.get('seti')
  const edited = editId ? sets.find((set) => set.id === editId && editable(set)) : undefined
  // "Kontrollo setet" mbetet nën fletë: pa të, ekrani poshtë kalonte te seti dhe kthehej me mbylljen.
  const openEdit = (set: SetRecord) => setParams(params.has('kontrollo') ? { kontrollo: '1', seti: set.id } : { seti: set.id })

  /**
   * "Ruaj setin" (§6, §0.3c): seti del menjëherë te tabela me "Zhbëj", pushimi nis, rekordi del te
   * banderola; baza shkruhet pas tij. Segmenti i shtohet setit të fundit.
   */
  function save(step: Step, values: SetValues) {
    const { slot: at, setNumber: number, technique, segment: due } = step
    const tracking = slotTracking(exercises[at.exerciseId]?.tracking ?? 'weight_reps', at.target)
    // Seti i ri e mbyll pushimin: njoftimi i tij anulohet (TH-09).
    if (rest.running) rest.skip()
    // "Zhbëj" e kthen kronometrin te "ndalur" me sekondat e ruajtura; synimi mbetet ai me të cilin u nis (V211).
    const clockRow = holds.read(session.id)
    const held = clockRow?.key === holdKey(at.slotId, number, at.exerciseId) && holdAt(clockRow, Date.now()).phase === 'stopped' ? clockRow : null
    holds.clear(session.id)
    setRestored(null)
    const weightKg = tracking === 'timed' ? null : values.weightKg
    const key = setKey({ slotId: at.slotId, setNumber: number })
    if (due) {
      const withSegment: SetRecord = { ...due.set, segments: [{ weightKg: tracking === 'weight_reps' ? weightKg : null, reps: values.reps ?? 0 }] }
      const done = enqueue(() =>
        saveSet(store, {
          id: due.set.id,
          sessionId: session.id,
          slot: due.slot,
          setNumber: due.set.setNumber,
          weightKg: due.set.weightKg,
          reps: due.set.reps,
          seconds: due.set.seconds,
          rir: due.set.rir,
          technique: due.set.technique,
          segments: withSegment.segments,
        }),
      )
      const token = local(key, withSegment, done)
      setUndo({ key, token, slotId: at.slotId, setId: due.set.id, setNumber: number, segment: true, base: due.set, text: setValue(withSegment, texts), values, hold: null, done })
      void savePulse()
      // Te superset-i segmenti e mbyll setin: tani vjen ushtrimi tjetër i grupit.
      setSelected(groupNext(plan, sets, due.slot))
      startRest(due.slot, sets)
      return
    }
    const id = crypto.randomUUID()
    const saved: SetRecord = {
      id,
      slotId: at.slotId,
      exerciseId: at.exerciseId,
      setNumber: number,
      weightKg,
      reps: values.reps,
      seconds: values.seconds,
      rir: values.rir,
      rpe: null,
      technique: technique.type,
      segments: [],
      // Pas setit më të ri të njohur, që seti i ri të jetë i fundit edhe për rekordet, kur ora e telefonit ndryshon.
      loggedAt: after(live.at(-1)?.loggedAt),
      notes: null,
    }
    const done = enqueue(() =>
      saveSet(store, { newId: id, sessionId: session.id, slot: at, setNumber: number, weightKg, reps: values.reps, seconds: values.seconds, rir: values.rir, technique: technique.type }),
    )
    const token = local(key, saved, done)
    const hold = held && { ...held, stopped: values.seconds }
    setUndo({ key, token, slotId: at.slotId, setId: id, setNumber: number, segment: false, base: null, text: setValue(saved, texts), values: held ? { ...values, seconds: held.goal } : values, hold, done })
    // Rekordi del në moment (§6, §0.3c): e1RM-ja ose pesha më e madhe për ato përsëritje; banderola
    // mbi pushimin dhe një dridhje e rëndë në vend të së lehtës së çdo ruajtjeje.
    const record = setRecord(asHistory(saved, plan, session.id), live)
    // "Rekord i ri" vetëm për e1RM-në (V217); pesha më e madhe për ato përsëritje del si rresht te pushimi.
    if (record?.kind === 'e1rm') {
      setBanner({ id, exercise: exercises[at.exerciseId]?.name ?? '', record })
      void recordPulse()
    } else void savePulse()
    if (technique.type === 'rest_pause' || technique.type === 'drop_set') {
      // Segmenti bëhet para çdo ushtrimi tjetër, edhe brenda një grupi.
      setSelected(null)
      if (technique.type === 'rest_pause') rest.start(technique.restSeconds ?? 15)
      return
    }
    // Ushtrimi i zgjedhur mbetet në ekran derisa t'i mbarojnë setet.
    // Te superset-i (V110) mbetet në ekran ushtrimi i radhës i grupit, edhe kur grupi u nis me dorë nga lista.
    if (places.has(at.slotId)) setSelected(groupNext(plan, [...sets, saved], at))
    else if (number >= at.sets) setSelected(null)
    startRest(at, [...sets, saved])
  }

  /** "Zhbëj": seti (ose segmenti) hiqet menjëherë nga ekrani, pushimi dhe njoftimi i tij ndalen. */
  function undoLast(entry: UndoEntry) {
    setUndo(null)
    rest.skip()
    setBanner((current) => (current?.id === entry.setId ? null : current))
    const done = enqueue(async () => {
      const written = await entry.done
      await undoSet(store, written.id, { segment: entry.segment })
    })
    local(entry.key, entry.segment && entry.base ? { ...entry.base, segments: [] } : null, done)
    setRestored({ key: entry.segment ? `${entry.key}:segment` : entry.key, values: entry.values })
    if (entry.hold) holds.write(session.id, entry.hold)
    // Segmenti i zhbërë pritet përsëri: ekrani e gjen vetë.
    setSelected(entry.segment ? null : entry.slotId)
  }

  const notice = undo ? <UndoToast key={undo.token} text={t(undo.segment ? 'session.undo.segment' : 'session.undo.saved', { set: undo.setNumber, value: undo.text })} setNumber={undo.setNumber} onUndo={() => undoLast(undo)} onExpire={() => setUndo((entry) => (entry?.token === undo.token ? null : entry))} /> : null

  const frame = (children: ReactNode, view: string, restNext: { exercise: string | null; text: string } | null = null, bannerTop = true) => (
    <SessionFrame
      view={view}
      progress={progress}
      position={position}
      // Mbrapa aty nga erdhi (zakonisht Sot); seanca mbetet e hapur dhe vazhdohet prej andej.
      onBack={() => (location.key === 'default' ? navigate('/', { replace: true }) : navigate(-1))}
      onList={() => openSheet('lista')}
      onMuscles={exercise ? () => openSheet('muskujt') : undefined}
      onVideo={videoTarget ? () => openSheet('video') : undefined}
      music={<MusicButton beat={beat} sessionId={session.id} onOpen={() => openSheet('ritmi')} onConnect={() => openSheet('lidh-muziken')} />}
      top={snapshot.free ? null : <SessionLighter snapshot={snapshot} started={sets.length > 0} />}
    >
      {children}
      {bannerTop ? <RecordBanner banner={banner} onDone={() => setBanner(null)} /> : null}
      {params.has('lista') ? (
        <ExerciseListSheet
          snapshot={snapshot}
          progress={progress}
          sets={sets}
          history={live}
          sessionId={session.id}
          elapsed={elapsedText(elapsed)}
          busy={busy}
          shownSlotId={slot?.slotId ?? null}
          onSelect={pick}
          onClose={closeSheet}
          onChange={(slotId) => {
            // Nga një ushtrim i bërë ekrani kthehet te radha, që ndërrimi të shihet.
            if (viewing !== null) setSelected(null)
            setParams({ ndrysho: slotId }, { replace: true })
          }}
          onLater={(slotId) => reorder(() => moveLater(store, orderChange(slotId)))}
          onDrop={(slotId) => reorder(() => dropToday(store, orderChange(slotId)))}
          onRestore={(slotId) => void enqueue(() => restoreSlot(store, orderChange(slotId)))}
          onAdapt={() => setParams({ pershtate: '1' }, { replace: true })}
          onFinish={() => setParams({ kontrollo: '1' }, { replace: true })}
          onAdd={() => openPicker('lista')}
          onRemove={removeExercise}
          onCancel={cancel}
          free={
            snapshot.free
              ? {
                  onAdd: () => openPicker('lista'),
                  onMove: (exerciseId, direction) => void enqueue(() => moveFreeExercise(store, session.id, exerciseId, direction)),
                  onRemove: removeExercise,
                  onDiscard: discard,
                }
              : null
          }
        />
      ) : null}
      {params.has('shto') ? <AddExerciseSheet busy={busy} today={!snapshot.free} onPick={addExercise} onClose={closeSheet} /> : null}
      {!snapshot.free && params.has('pershtate') ? (
        <AdaptSheet
          busy={busy}
          action={() => t('adapt.apply')}
          onApply={({ options, library }) => reorder(() => applyAdaptation(store, library, options))}
          onRestore={() => reorder(() => clearAdaptation(store))}
          onClose={closeSheet}
        />
      ) : null}
      {/* Te korniza dhe me ushtrimin te adresa: një set nga njoftimi e ndërron ekranin poshtë, jo tekstin që po shkruhet. */}
      {noted ? <ExerciseNoteSheet key={noted.id} name={noted.name} note={noted.note} exerciseId={() => noted.id} onClose={closeSheet} /> : null}
      {changing && !snapshot.free ? <ChangeExerciseSheet plan={plan} slot={changing} exercises={exercises} template={snapshot.template} snapshot={snapshot} onClose={closeSheet} /> : null}
      {params.has('muskujt') && exercise ? <ExerciseMusclesSheet exercise={exercise} onClose={closeSheet} /> : null}
      {params.has('video') && videoTarget ? <FormVideoScreen target={videoTarget} onClose={closeSheet} /> : null}
      {params.has('videoja') && demo && exercise ? <ExerciseVideoSheet chosen={demo} name={exercise.name} onClose={closeSheet} /> : null}
      {params.has('ritmi') && beatContext ? (
        <BodyBeatScreen
          beat={beat}
          context={beatContext}
          rest={rest.running ? { remaining: rest.remaining, total: rest.total, next: restNext } : null}
          onClose={closeSheet}
          onTap={() => setParams({ ritmi: '1', prek: '1' })}
        />
      ) : null}
      {params.has('prek') && beat.session ? <TapSheet beat={beat} onClose={closeSheet} /> : null}
      {params.has('lidh-muziken') ? <MusicConnectScreen beat={beat} sessionId={session.id} onClose={closeSheet} /> : null}
      {/* Fleta e historikut mban rregullin e vet (e1RM-ja): "nuk është më rekord" vlen për rekordin e e1RM-së. */}
      {edited ? <EditSavedSet set={edited} snapshot={snapshot} history={{ ...history, sets: live }} record={records.get(edited.id)?.kind === 'e1rm'} onRemove={snapshot.free ? removeSet : undefined} onClose={closeSheet} /> : null}
    </SessionFrame>
  )

  // Seti që vjen (te seti dhe te pushimi): vlerat e propozuara, të njëjta me njoftimin e seancës
  // (`program/next-set.ts`). Pesha e setit të parë: rreshti i "Peshave të javës", përndryshe propozimi i §7.
  const active = viewing === null
  // Një recetë "Kohë" e vënë vetë te një ushtrim me përsëritje hap kronometrin (V228e).
  const tracking: Tracking = slot ? slotTracking(exercise?.tracking ?? 'weight_reps', slot.target) : 'weight_reps'
  const weightUnit = useWeightUnit()
  // Hapi në njësinë e zgjedhur (stepper-i) dhe në kg (drop set-i): 2,5 kg ose 5 lb për shufrën (V115).
  const step = exercise ? weightStep(exercise.equipment, weightUnit, history.weightSteps) : weightUnit === 'lb' ? 5 : 2.5
  const dropStepKg = exercise ? stepKg(exercise.equipment, weightUnit, history.weightSteps) : 2.5
  const lastSaved = slot ? lastInSlot(sets, slot) : undefined
  const week = slot ? weekOf(slot) : undefined
  const drop = (base: number) =>
    slot ? dropWeight(live, { exerciseId: slot.exerciseId, run: plan.run, blockPosition: plan.blockPosition }, base, slot.technique.type === 'drop_set' ? slot.technique : {}, dropStepKg, week?.weekKg != null) : null
  // Ushtrimi pa histori (V212): pesha e nisjes para setit të parë, dhe ndreqja e setit të dytë prej të parit.
  const fresh = slot ? firstTime(history.sets, slot.exerciseId, session.id) : false
  const adjusted =
    slot && exercise && !segment
      ? adjustedWeight({ last: soleSet(sets, slot), target: slot.target, exercise, stepKg: dropStepKg, fresh, maxDumbbellKg: history.maxDumbbellKg })
      : null
  const start = week && !lastSaved ? week.start : null
  const proposed: SetValues | null = !slot
    ? null
    : segment
      ? segmentDefaults(segment.set, segment.set.technique === 'drop_set' ? drop(segment.set.weightKg ?? 0) : null)
      : setDefaults(slot, lastSaved, week?.weightKg ?? week?.start?.weightKg ?? null, adjusted)
  // "Ndrysho" te njoftimi hap këtë set me përsëritjet ose sekondat e zgjedhura atje (V2-E1-08).
  const fromNotification = opened !== null && slot !== null && !segment && opened.slotId === slot.slotId && opened.setNumber === setNumber
  const stepKey = slot ? `${setKey({ slotId: slot.slotId, setNumber })}${segment ? ':segment' : ''}` : ''
  const defaults: SetValues | null =
    proposed && restored?.key === stepKey ? restored.values : proposed && fromNotification ? { ...proposed, ...opened.values } : proposed
  const technique: Technique = slot && setNumber === techniqueSet(slot) && !segment ? slot.technique : { type: 'none' }
  const dropTo = slot?.technique.type === 'drop_set' ? drop(lastSaved?.weightKg ?? defaults?.weightKg ?? 0) : null
  const restPauseSeconds = slot?.technique.type === 'rest_pause' ? (slot.technique.restSeconds ?? 15) : null
  const rowsFor = (at: PlannedSlot, activeSet: number | null) =>
    setTable({
      slot: at,
      sets,
      active: activeSet,
      segment: Boolean(segment),
      weekWeightKg: weekOf(at)?.weightKg ?? weekOf(at)?.start?.weightKg ?? null,
      adjustedKg: at.slotId === slot?.slotId ? adjusted?.weightKg : null,
      history: live,
      at: { exerciseId: at.exerciseId, blockPosition: plan.blockPosition, run: plan.run, week: plan.week, lastRun: snapshot.lastRun?.[at.exerciseId], sessionId: session.id },
    })

  if (snapshot.free && plan.slots.length === 0) {
    return frame(
      <>
        <FreeEmpty />
        <SessionFooter>
          <Button variant="primary" size="xl" disabled={busy} onClick={() => openPicker('1')}>
            {t('free.add')}
          </Button>
          <Button variant="ghost" size="lg" disabled={busy} onClick={discard}>
            {t('free.discard')}
          </Button>
        </SessionFooter>
      </>,
      'bosh',
    )
  }

  // "Kontrollo setet" para "Mbyll stërvitjen" (bordi "Mbyllja · Kontrollo"): nga lista, nga ushtrimi i bërë,
  // dhe vetë kur të gjitha setet janë bërë.
  const allDone = progress.current === null && !segment
  // "Edhe një set" te ushtrimi i setit të fundit (V241b).
  const lastEntry = lastSlot && progress.slots.find((entry) => entry.slot.slotId === lastSlot.slotId)
  const anotherSet =
    lastEntry && takesAnother(lastEntry, snapshot.dropped) ? (
      <AnotherSetButton className="px-2" exercise={exercises[lastEntry.slot.exerciseId]?.name ?? ''} onAdd={() => changeSetsOf(lastEntry, 1)} />
    ) : null
  if (params.has('kontrollo') || (allDone && viewing === null && !rest.running)) {
    const lastIndex = Math.max(0, ...progress.slots.map((entry, index) => (entry.done > 0 ? index : 0)))
    return frame(
      <ReviewView
        progress={progress}
        sets={sets}
        exercises={exercises}
        history={live}
        sessionId={session.id}
        minutes={Math.max(0, Math.round(elapsed / 60))}
        busy={busy}
        notice={notice}
        free={Boolean(snapshot.free)}
        onEdit={openEdit}
        onFinish={finish}
        onAdd={snapshot.free && !params.has('kontrollo') ? () => openPicker('1') : undefined}
        more={
          params.has('kontrollo') ? null : (
            <div className={cn('grid gap-2', !snapshot.free && anotherSet && 'grid-cols-2')}>
              {anotherSet}
              {snapshot.free ? null : (
                <Button variant="outline" ground="page" className="px-2" disabled={busy} onClick={() => openPicker('1')}>
                  <Icon name="plus" size={18} />
                  {t('extra.addExercise')}
                </Button>
              )}
            </div>
          )
        }
        // Kur "Jo sot" i ka hequr të gjitha, s'ka ushtrim ku të kthehet: hapet lista, ku është "Kthe".
        onBack={() => (params.has('kontrollo') ? navigate(-1) : plan.slots.length ? setSelected(plan.slots[lastIndex].slotId) : openSheet('lista'))}
      />,
      'review',
    )
  }

  if (rest.running && lastSet && viewing === null) {
    let next: { exercise: string | null; text: string } | null = null
    if (segment) {
      next = {
        exercise: null,
        text: t(segment.set.technique === 'drop_set' ? 'session.segment.dropSet' : 'session.segment.restPause', { set: segment.set.setNumber, sets: segment.slot.sets }),
      }
    } else if (current && slot) {
      next = {
        exercise: lastSet.slotId === slot.slotId ? null : (exercise?.name ?? null),
        text: t('session.setOf', {
          set: current.done + 1,
          sets: slot.sets,
          target: loadText(adjusted?.weightKg ?? weightOf(slot) ?? week?.start?.weightKg ?? null, slot.target, texts, current.done + 1 === slot.sets),
        }),
      }
    }
    // Pushimi para setit që vjen (bordet "Pushimi · Zhbëj" dhe "Pushimi · ushtrimi i ri"): tabela e
    // ushtrimit, ose lëvizja dhe sinjalet e ushtrimit të ri; "Ruaj setin N" ruan setin me vlerat e propozuara.
    const coming: RestNext | null =
      slot && current && defaults
        ? {
            key: `${slot.slotId}:${setNumber}:${segment ? 'segment' : 'set'}`,
            exercise: exercise ?? null,
            slot,
            setNumber,
            segment: segment ? segment.set.technique : null,
            newExercise: lastSet.slotId !== slot.slotId && current.done === 0 && !segment,
            weightKg: tracking === 'timed' ? null : defaults.weightKg,
            reps: tracking === 'timed' ? null : defaults.reps,
            tracking,
            rows: rowsFor(slot, setNumber),
            dropTo,
            restPauseSeconds,
            note: segment ? null : startNote(texts, weightUnit, { start, adjusted, weightKg: defaults.weightKg }),
            canSave: !(weights === undefined && !lastSaved) && !(tracking === 'weight_reps' && defaults.weightKg <= 0) && (tracking === 'timed' ? (defaults.seconds ?? 0) > 0 : (defaults.reps ?? 0) > 0),
          }
        : null
    return frame(
      <RestView
        rest={rest}
        saved={undo?.setId === lastSet.id || undo?.key === setKey(lastSet) ? null : lastSet}
        next={coming}
        records={records}
        weightRecord={sessionWeightRecords(live, session.id).get(lastSet.id) ?? null}
        notice={notice}
        exercise={exercises[lastSet.exerciseId]?.name ?? null}
        banner={banner}
        onBannerDone={() => setBanner(null)}
        onEdit={openEdit}
        onNote={openNote}
        onSave={(reps) => {
          if (slot && defaults) save({ slot, setNumber, technique, segment }, reps === undefined ? defaults : { ...defaults, reps })
        }}
        // Një set me kohë matet te kronometri (V211): pushimi mbyllet dhe del ekrani i setit.
        onClock={() => rest.skip()}
        more={segment ? null : anotherSet}
        // Te stërvitja e lirë pushimi vjen edhe pas setit të fundit: aty shtohet ushtrimi tjetër, ose mbyllet.
        free={snapshot.free ? { onAdd: () => openPicker('1'), onReview: () => setParams({ kontrollo: '1' }) } : null}
      />,
      `rest:${lastSet.id}:${lastSet.segments.length}`,
      next,
      false,
    )
  }

  if (!current || !slot || !defaults) return frame(<main className="flex-1" />, '')

  const previous = segment
    ? null
    : reference(live, { exerciseId: slot.exerciseId, blockPosition: plan.blockPosition, run: plan.run, week: plan.week, lastRun: snapshot.lastRun?.[slot.exerciseId], setNumber, sessionId: session.id, slotId: slot.slotId })
  // Setet e ruajtura të seancës me mënyrën dhe muskujt e ushtrimit: ngrohja (V156, V245).
  const saved = sets.map((set) => ({ weightKg: set.weightKg, tracking: exercises[set.exerciseId]?.tracking ?? 'weight_reps', exercise: exercises[set.exerciseId] }))
  const rows = rowsFor(slot, active ? setNumber : null)
  const folded = foldedSlots[slot.slotId] ?? (current.done > 0 || segment !== null)
  // "Vazhdo te X": segmenti që pret del para ushtrimit të radhës, ndaj butoni thotë ushtrimin e tij.
  const nextSlot = waiting && !isSkipped(waiting.set.id) ? waiting.slot : progress.current !== null ? progress.slots[progress.current].slot : null
  const continueTo = !active && nextSlot ? (exercises[nextSlot.exerciseId]?.name ?? '') : null

  // Superset-i ose qarku (V110): çipi mbi emrin dhe rreshti i raundit poshtë sinjaleve.
  const place = places.get(slot.slotId)
  const groupLabel = place
    ? t('superset.place', { name: t(`superset.name.${place.group.kind}`, { letter: place.group.letter }), index: place.index + 1, size: place.group.keys.length })
    : null
  let roundNote: string | null = null
  if (place && active && !segment) {
    // Si pas ruajtjes së këtij seti: raundi vazhdon (ushtrimi tjetër, pa pushim) ose mbyllet (pushimi i slotit).
    const after = [...sets, { slotId: slot.slotId }]
    const seconds = restAfterSet(plan, after, slot)
    const coming = plan.slots.find((entry) => entry.slotId === groupNext(plan, after, slot))
    if (seconds > 0) roundNote = t('superset.session.afterRound', { time: clock(seconds) })
    else if (coming) roundNote = t('superset.session.then', { exercise: exercises[coming.exerciseId]?.name ?? '' })
  }

  return frame(
    <SetView
      key={`${slot.slotId}:${setNumber}:${active ? '' : 'view:'}${segment ? 'segment' : 'set'}:${slot.exerciseId}${fromNotification ? `:${opened.id}` : ''}${lastSaved ? '' : `:${slot.sets}`}${restored?.key === stepKey ? ':zhbere' : ''}`}
      mode={active ? 'set' : 'view'}
      sessionId={session.id}
      slotId={slot.slotId}
      draftKey={`${session.id}:${stepKey}:${slot.exerciseId}${fromNotification ? `:${opened.id}` : ''}`}
      saved={saved}
      exercise={exercise}
      exerciseName={exercise?.name ?? ''}
      todayOnly={slot.slotId in snapshot.swaps}
      keep={
        active && !segment && slot.slotId in snapshot.swaps ? (
          <KeepSwapRow
            key={`${slot.slotId}:${slot.exerciseId}`}
            keep={{ sessionId: session.id, workout: workoutKey(snapshot.pointer), slotId: slot.slotId, exerciseId: slot.exerciseId }}
            plan={plan}
            name={exercise?.name ?? ''}
            planned={{ id: snapshot.swaps[slot.slotId], name: exercises[snapshot.swaps[slot.slotId]]?.name ?? '' }}
          />
        ) : null
      }
      tracking={segment && tracking !== 'weight_reps' ? 'bodyweight_reps' : tracking}
      target={slot.target}
      setNumber={setNumber}
      sets={slot.sets}
      done={current.done}
      restSeconds={slot.restSeconds}
      group={groupLabel}
      round={roundNote}
      segment={segment ? segment.set.technique : null}
      defaults={defaults}
      follow={!lastSaved}
      refollow={fresh && Boolean(lastSaved)}
      pending={weights === undefined && !lastSaved}
      step={step}
      previous={previous}
      // "Zgjidh peshën" vlen deri te seti i parë: pas tij pesha e zgjedhur është te numri.
      basis={lastSaved && week?.proposal.basis?.kind === 'choose' ? null : (week?.proposal.basis ?? null)}
      start={start}
      adjusted={adjusted}
      weekKg={week?.weekKg ?? null}
      weekWeightKg={snapshot.free ? null : (week?.weightKg ?? null)}
      history={live}
      rows={rows}
      records={records}
      dropTo={dropTo}
      restPauseSeconds={restPauseSeconds}
      dots={{ count: plan.slots.length, shown: shownIndex ?? 0, done: progress.slots.map((entry) => entry.done >= entry.slot.sets) }}
      onSwipe={(direction) => go((shownIndex ?? 0) + direction)}
      folded={active ? folded : (foldedSlots[slot.slotId] ?? true)}
      onFold={(value) => setFoldedSlots((state) => ({ ...state, [slot.slotId]: value }))}
      onVideo={() => openSheet('videoja')}
      onNote={() => openNote(slot.exerciseId)}
      onEdit={openEdit}
      notice={notice}
      continueTo={continueTo}
      onContinue={() => setSelected(null)}
      onReview={() => setParams({ kontrollo: '1' })}
      setCount={
        snapshot.free ? (
          <FreeSetCount sets={slot.sets} done={current.done} onChange={(count) => void enqueue(() => setFreeSets(store, session.id, slot.exerciseId, count))} />
        ) : segment ? null : (
          <ExtraSetCount entry={current} slots={plan.slots} dropped={snapshot.dropped} exercise={exercise?.name ?? ''} onChange={(change) => changeSetsOf(current, change)} />
        )
      }
      busy={busy}
      onSave={(values) => save({ slot, setNumber, technique, segment }, values)}
      onSkipSegment={
        segment
          ? () => {
              setJustSkipped((ids) => [...ids, segment.set.id])
              void skipSegment(store, session.id, segment.set.id)
              setSelected(groupNext(plan, sets, segment.slot))
              startRest(segment.slot, sets)
            }
          : undefined
      }
    />,
    `${active ? 'set' : 'view'}:${slot.slotId}:${slot.exerciseId}:${active ? setNumber : ''}:${segment ? 'segment' : ''}`,
  )
}

/**
 * Korniza e seancës: shiriti i seteve, kreu me "Mbrapa", listën e ushtrimeve, dhe djathtas muzikën
 * (0.23: ikona që zë vendin e mini-player-it), videon e formës dhe muskujt, si te bordi "Seanca".
 */
function SessionFrame({
  view,
  progress,
  position,
  onBack,
  onList,
  onMuscles,
  onVideo,
  music,
  top,
  children,
}: {
  /** Pamja në ekran; kur ndryshon, faqja hapet nga kreu. */
  view: string
  progress: SessionProgress
  /** "1 nga 9 · 06:10" */
  position: string
  onBack: () => void
  onList: () => void
  onMuscles?: () => void
  onVideo?: () => void
  /** Ikona e muzikës ("Trupi në ritëm"); pa plugin nuk vizaton asgjë. */
  music?: ReactNode
  /** Sugjerimi ose shiriti i seancës më të lehtë, nën kre (V50). */
  top?: ReactNode
  children: ReactNode
}) {
  const { t } = useI18n()
  useScrollTop(view)
  return (
    <div className="flex min-h-dvh flex-col bg-background pt-[var(--safe-top)]">
      <div aria-hidden className="fixed inset-x-0 top-0 z-30 h-[var(--safe-top)] bg-background" />
      <div className="mx-auto flex w-full max-w-[480px] flex-1 flex-col">
        <SessionBar progress={progress} />
        <header className="grid h-14 shrink-0 grid-cols-[1fr_auto_1fr] items-center px-2">
          <Button variant="ghost" size="icon" aria-label={t('common.back')} className="justify-self-start rounded-pill" onClick={onBack}>
            <Icon name="mbrapa" size={22} />
          </Button>
          <Button
            variant="ghost"
            aria-haspopup="dialog"
            aria-label={t('session.openList', { position })}
            className="justify-self-center gap-1.5 px-2 tabular-nums text-muted-foreground"
            onClick={onList}
          >
            {position}
            <Icon name="poshte" size={18} />
          </Button>
          <div className="flex justify-end">
            {music}
            {onVideo ? (
              <Button variant="ghost" size="icon" aria-label={t('session.filmYourself')} className="rounded-pill" onClick={onVideo}>
                <Icon name="kamera-video" size={22} />
              </Button>
            ) : null}
            {onMuscles ? (
              <Button variant="ghost" size="icon" aria-label={t('session.muscles')} className="rounded-pill" onClick={onMuscles}>
                <Icon name="muskujt" size={22} />
              </Button>
            ) : null}
          </div>
        </header>
        <HeartRateLine />
        {top}
        {children}
      </div>
    </div>
  )
}

/** Shiriti i seancës: një pjesë për çdo ushtrim, sa më e gjatë aq më shumë sete; mbushet me setet e bëra. */
function SessionBar({ progress }: { progress: SessionProgress }) {
  const { t } = useI18n()
  return (
    <div
      role="progressbar"
      aria-label={t('session.progress')}
      aria-valuemin={0}
      aria-valuemax={progress.totalSets}
      aria-valuenow={progress.doneSets}
      aria-valuetext={t('session.progressValue', { done: progress.doneSets, total: progress.totalSets })}
      className="flex shrink-0 gap-1 px-4 pt-2.5"
    >
      {progress.slots.map((entry) => (
        <div key={entry.slot.slotId} className="h-1 basis-0 overflow-hidden rounded-pill bg-track" style={{ flexGrow: entry.slot.sets }}>
          <div className="h-full bg-ember" style={{ width: `${(entry.done / entry.slot.sets) * 100}%` }} />
        </div>
      ))}
    </div>
  )
}

/**
 * Fundi i ekranit: veprimi kryesor ("Ruaj setin", "Mbyll stërvitjen"), ngjitur poshtë që të duket edhe kur
 * tabela e seteve është e gjatë; `main` sipër ka `flex-1`.
 */
function SessionFooter({ children }: { children: ReactNode }) {
  return <div ref={pageFoot} className="sticky bottom-0 z-10 flex shrink-0 flex-col gap-2 border-t border-border bg-background px-4 pt-2.5 pb-[calc(var(--safe-bottom)+20px)]">{children}</div>
}

function SetView({
  mode,
  sessionId,
  slotId,
  draftKey,
  saved,
  exercise,
  exerciseName,
  todayOnly,
  keep,
  tracking,
  target,
  setNumber,
  sets,
  done,
  restSeconds,
  group,
  round,
  segment,
  defaults,
  follow,
  refollow,
  pending,
  step,
  previous,
  basis,
  start: startWith,
  adjusted,
  weekKg,
  weekWeightKg,
  history,
  rows,
  records,
  dropTo,
  restPauseSeconds,
  dots,
  onSwipe,
  folded,
  onFold,
  onVideo,
  onNote,
  onEdit,
  notice,
  continueTo,
  onContinue,
  onReview,
  setCount,
  busy,
  onSave,
  onSkipSegment,
}: {
  /** `set`: seti aktiv me stepper-in; `view`: një ushtrim i bërë, me setet që ndryshohen. */
  mode: 'set' | 'view'
  sessionId: string
  slotId: string
  /** Seti i ekranit te kujtesa e vlerave të paruajtura (`setDrafts`). */
  draftKey: string
  /** Setet e ruajtura të seancës, me mënyrën dhe muskujt e ushtrimit (ngrohja, V156, V245). */
  saved: readonly WorkedSet[]
  exercise: ExerciseRecord | undefined
  exerciseName: string
  /** Ushtrimi i ndërruar "Vetëm sot" (V111): etiketa e qetë pranë emrit. */
  todayOnly: boolean
  /** "Mbaje për gjithë fazën?" (V243). */
  keep: ReactNode
  tracking: Tracking
  target: Target
  setNumber: number
  sets: number
  /** Setet e ruajtura të ushtrimit. */
  done: number
  /** Pushimi pas setit (receta e slotit), te nëntitulli. */
  restSeconds: number
  /** Çipi i grupit ('Superset A · 1 nga 2'), kur sloti është në grup. */
  group: string | null
  /** Rreshti i raundit poshtë sinjaleve: 'Pastaj: …, pa pushim' ose 'Pas raundit: pushim …'. */
  round: string | null
  /** Segmenti që po regjistrohet, ose null për një set të zakonshëm. */
  segment: Technique['type'] | null
  defaults: SetValues
  /** Pa set të ruajtur të slotit: numrat ndjekin propozimin kur ai ndryshon (peshat e javës). */
  follow: boolean
  /** Ushtrim pa histori me një set të ruajtur: numri që s'u prek ndjek propozimin kur ndreqet seti i mëparshëm. */
  refollow: boolean
  /** Pesha e javës ende po lexohet: vendi i saj mbetet bosh dhe "Ruaj setin" pret. */
  pending: boolean
  step: number
  previous: Reference | null
  basis: WeightBasis | null
  /** Pesha e nisjes dhe ndreqja e setit të dytë (V212), për rreshtin poshtë numrit. */
  start: StartWeight | null
  adjusted: Adjusted | null
  /** Pesha e javës kur e ka ulur "Mirë se u ktheve" ose seanca më e lehtë: "ishte 25 kg". */
  weekKg: number | null
  /** Pesha e javës e slotit, për çipin te tastiera. */
  weekWeightKg: number | null
  history: HistorySet[]
  /** Rreshtat e tabelës së seteve (`setTable`). */
  rows: SetRow<SetRecord>[]
  records: ReadonlyMap<string, unknown>
  dropTo: number | null
  restPauseSeconds: number | null
  /** Pikat poshtë kreut: një për ushtrim, i shfaquri si vijë prushi. */
  dots: { count: number; shown: number; done: boolean[] }
  /** Rrëshqitja anash: −1 ushtrimi i mëparshëm, +1 i radhës. */
  onSwipe: (direction: -1 | 1) => void
  folded: boolean
  onFold: (folded: boolean) => void
  onVideo: () => void
  /** Fleta e shënimit (V182), te korniza. */
  onNote: () => void
  onEdit: (set: SetRecord) => void
  /** "Zhbëj" mbi veprimin kryesor. */
  notice: ReactNode
  /** Te një ushtrim i bërë: ushtrimi ku vazhdon seanca; null kur të gjitha setet janë bërë. */
  continueTo: string | null
  onContinue: () => void
  /** "Kontrollo setet", kur të gjitha setet janë bërë. */
  onReview: () => void
  /** "Shto një set" dhe "Hiq një set" poshtë tabelës, te stërvitja e lirë. */
  setCount: ReactNode
  busy: boolean
  onSave: (values: SetValues) => void
  onSkipSegment?: () => void
}) {
  const texts = useI18n()
  const weightUnit = useWeightUnit()
  const { t, fmt } = texts
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  // Vlerat që përdoruesi ndryshoi pa i ruajtur mbeten kur del nga seanca (njoftimi i ujit, një tab) dhe kthehet (V176a).
  const { weightKg: fromKg, rir: fromRir } = defaults
  const fromReps = defaults.reps ?? 0
  const fromSeconds = defaults.seconds ?? 0
  const [start] = useState(() => {
    const from = { weightKg: fromKg, reps: fromReps, seconds: fromSeconds, rir: fromRir }
    return (mode === 'set' ? setDrafts.read(draftKey, from) : undefined) ?? from
  })
  const [weightKg, setWeight] = useState(start.weightKg)
  const [reps, setReps] = useState(start.reps)
  const [typedSeconds, setSeconds] = useState(start.seconds)
  const [rir, setRir] = useState(start.rir)
  // Propozimi i ri (pesha e javës që sapo u lexua ose ndryshoi) hyn pa e rivizatuar ekranin.
  const source = follow && !pending ? `${fromKg}:${fromReps}:${fromSeconds}:${fromRir}` : null
  const [seen, setSeen] = useState(source)
  if (source !== null && source !== seen) {
    setSeen(source)
    const from = { weightKg: fromKg, reps: fromReps, seconds: fromSeconds, rir: fromRir }
    const draft = mode === 'set' ? setDrafts.read(draftKey, from) : undefined
    setWeight((draft ?? from).weightKg)
    // Pas pritjes së parë përsëritjet që u prekën ndërkohë mbeten.
    if (draft || seen !== null) {
      setReps((draft ?? from).reps)
      setSeconds((draft ?? from).seconds)
      setRir((draft ?? from).rir)
    }
  }
  // Te një ushtrim pa histori ndreqja e setit 1 ndryshon peshën e setit 2 (V212): numri që s'u prek ndjek propozimin
  // e ri; ai që u shkrua me dorë mbetet.
  const [base, setBase] = useState({ weightKg: fromKg, reps: fromReps, seconds: fromSeconds, rir: fromRir })
  if (refollow && (base.weightKg !== fromKg || base.reps !== fromReps || base.seconds !== fromSeconds || base.rir !== fromRir)) {
    setBase({ weightKg: fromKg, reps: fromReps, seconds: fromSeconds, rir: fromRir })
    if (weightKg === base.weightKg) setWeight(fromKg)
    if (reps === base.reps) setReps(fromReps)
    if (typedSeconds === base.seconds) setSeconds(fromSeconds)
    if (rir === base.rir) setRir(fromRir)
  }
  useEffect(() => {
    if (mode === 'set' && !pending) setDrafts.write(draftKey, { weightKg: fromKg, reps: fromReps, seconds: fromSeconds, rir: fromRir }, { weightKg, reps, seconds: typedSeconds, rir })
  }, [mode, pending, draftKey, weightKg, reps, typedSeconds, rir, fromKg, fromReps, fromSeconds, fromRir])
  const timed = tracking === 'timed'
  // Kronometri (V211): pas "Ndal" sekondat e setit janë ato që u mbajtën.
  const hold = useHold(sessionId, slotId, setNumber, exercise?.id ?? '')
  const seconds = hold.view?.phase === 'stopped' ? hold.view.seconds : typedSeconds
  // Pas "Ndal" ndryshohen vetëm sekondat e mbajtura; synimi (`typedSeconds`) mbetet (V211).
  const changeSeconds = (value: number) => {
    if (hold.view?.phase === 'stopped') hold.edit(value)
    else setSeconds(value)
  }
  // Një slot me peshë (jo pesha e trupit, jo me kohë) nuk ruhet me 0 kg: pesha shkruhet fillimisht.
  const needsWeight = !pending && tracking === 'weight_reps' && weightKg <= 0
  const weightNeededId = useId()
  const guide = useSessionGuide(exercise)
  // Ritmi i setit (V228): numëron vetëm sa hapet; "Ndal" i çon përsëritjet e plota te stepper-i, asgjë nuk ruhet vetë.
  const rhythm = useRhythm({
    sessionId,
    key: holdKey(slotId, setNumber, exercise?.id ?? ''),
    exerciseId: exercise?.id ?? '',
    name: exerciseName,
    guideTempo: tempoOf(guide.guide?.tempo),
    lastRep: target.kind === 'reps' ? target.max : null,
  })
  const stopRhythm = () => {
    const count = rhythm.stop()
    if (count > 0) setReps(count)
  }
  const editing = params.get('shkruaj')
  const edit = (field: 'pesha' | 'perseritjet' | 'sekondat') => setParams({ shkruaj: field })
  const clamp = (value: number, max = 999) => Math.min(max, Math.max(0, Math.round(value * 100) / 100))
  // Disqet për anë nën peshën (V141, P4): vetëm ushtrimet me shufër dhe në kg, me shufrën e ruajtur të
  // ushtrimit (e njëjta llogaritje si te tastiera); një peshë që disqet nuk e bëjnë nuk tregohet.
  // Shufra lexohet edhe në lb, për shufrën bosh të ngrohjes.
  const onBar = !timed && exercise?.equipment === 'barbell'
  const barbell = onBar && weightUnit === 'kg'
  const barKg = useLocalQuery(() => (onBar && exercise ? exerciseBar(store, exercise.id) : Promise.resolve(null)), [onBar, exercise?.id])
  const gym = useLocalQuery(() => (onBar ? readGym(store) : Promise.resolve(null)), [onBar])
  const split = barbell && barKg != null && gym ? platesPerSide(weightKg, barKg, gym.plates) : null
  const barSheetReady = barbell && barKg != null && Boolean(gym) && !pending
  // Ngrohja (V156): para setit të parë të punës së ushtrimit të parë të rëndë, dhe e shkurtër para një
  // lëvizjeje të përbërë me muskul të ftohtë (V245), nga pesha në stepper, poshtë te hapi i pajisjes; te
  // shufra pret leximin e shufrës, që peshat të mos ndryshojnë pas tij.
  const warmupOf = (workKg: number) => warmupDue({ tracking, workKg, doneInSlot: done, saved, exercise })
  const warmupKind = mode === 'set' && !segment && (!onBar || barKg != null) ? warmupOf(weightKg) : null
  const warmup = warmupKind ? warmupSets({ workKg: weightKg, round: (kg) => roundToStep(kg, weightUnit, step), barKg: onBar ? (barKg ?? null) : null, kind: warmupKind, gymPlates: gym?.plates }) : []
  const warmupMarks = useWarmupMarks(sessionId, slotId)
  // Vendi i ngrohjes mbahet sa priten pesha dhe shufra, që tabela të mos kërcejë.
  const warmupHeld = mode === 'set' && !segment && onBar && (pending || barKg == null) && warmupOf(pending ? WARMUP_MIN_KG : weightKg) !== null
  const oneDumbbell = tracking === 'weight_reps' && exercise !== undefined && perDumbbell(exercise)
  const note = segment ? null : startNote(texts, weightUnit, { start: startWith, adjusted, weightKg })
  // Rreshti i kreut është ai i peshës së propozuar: kur numri ndryshon fshihet, por vendin e mban (V217).
  const startSource = segment ? null : startNote(texts, weightUnit, { start: startWith, adjusted, weightKg: fromKg })
  const guided = mode === 'set' && !segment && saved.length === 0
  const subtitle = segment
    ? t(segment === 'drop_set' ? 'session.segment.dropSet' : 'session.segment.restPause', { set: setNumber, sets })
    : t('session.setOf', { set: setNumber, sets, target: targetText(target, texts, setNumber === sets) })
  const range = rangeText(target, fmt, setNumber === sets)
  const bounds = target.kind === 'reps' ? { min: target.min, max: target.max } : target.kind === 'timed' ? null : { min: target.reps, max: target.reps }
  const hint = !segment && tracking === 'weight_reps' && bounds ? recordHint(history, { exerciseId: exercise?.id ?? '', weightKg, sessionId, ...bounds }) : null
  const keypadFor = t('session.keypad.for', { exercise: exerciseName, set: setNumber })
  const ready = useTapGuard()
  const swipe = useSwipe(onSwipe)
  const viewing = mode === 'view'

  const card = (
    <div className="flex flex-col gap-3 rounded-lg border-2 border-ember-text bg-surface p-3">
      <ActiveHeader
        setNumber={setNumber}
        segment={segment}
        previous={segment ? null : previous}
        weightKg={timed || pending ? null : weightKg}
        tracking={tracking}
        lighter={weekKg !== null}
        source={startSource}
        sourceHidden={note === null}
        action={
          timed ? null : rhythm.view ? (
            <Button variant="outline" ground="card" aria-pressed={rhythm.sound} onClick={() => rhythm.setSound(!rhythm.sound)} className={cn('-my-2.5 gap-1 px-2.5 text-sm', rhythm.sound && 'border-foreground')}>
              {rhythm.sound ? <Icon name="zgjedhur" size={16} /> : null}
              {t('rhythm.sound')}
            </Button>
          ) : (
            <Button variant="outline" ground="card" onClick={rhythm.start} className="-my-2.5 gap-1 px-2.5 text-sm">
              <Icon name="metronomi" size={16} />
              {t('rhythm.title')}
            </Button>
          )
        }
      />
      {timed ? (
        <HoldDial timer={hold} setNumber={setNumber} seconds={seconds} onChange={(value) => changeSeconds(clamp(value, 3600))} onEdit={() => edit('sekondat')} />
      ) : rhythm.view ? (
        <RhythmDial timer={rhythm} onStop={stopRhythm} />
      ) : (
        <Stepper
          size="card"
          weight={weightKg}
          weightPending={pending}
          reps={reps}
          weightStep={step}
          label={t('session.setLabel', { set: setNumber })}
          repsCaption={range && !segment ? t('session.table.repsTarget', { range }) : undefined}
          canLowerWeight={weightKg > 0}
          canLowerReps={reps > 1}
          onWeightStep={(direction) => setWeight((value) => clamp(stepWeight(value, direction, step, weightUnit)))}
          onRepsStep={(direction) => setReps((value) => clamp(value + direction, MAX_REPS))}
          onEditWeight={() => edit('pesha')}
          onEditReps={() => edit('perseritjet')}
          className={barbell ? 'gap-2.5' : undefined}
        />
      )}
      {/* Vizatimi me "Për anë" në krah (V227a): një prekje hap fletën e shufrës; vendi mbahet sa lexohet. */}
      {barSheetReady && barKg != null ? (
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={() => setParams({ shufra: '1' })}
          className="-my-3 flex h-11 w-full shrink-0 items-center gap-3 rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
        >
          <BarbellSide plates={split?.plates ?? []} className="min-w-0 flex-1" />
          <span className="min-w-0 flex-1 text-left text-[13px] leading-4 text-muted-foreground tabular-nums">
            {split?.plates.length
              ? t('session.perSide', { plates: split.plates.map((plate) => fmt.number(plate)).join(' + ') })
              : t(split ? 'session.keypad.emptyBar' : weightKg < barKg ? 'session.keypad.belowBar' : 'gym.noLoad')}
          </span>
        </button>
      ) : barbell ? (
        <div aria-hidden className="-my-3 h-11 shrink-0" />
      ) : null}
      {!timed && weekKg !== null && weekKg !== weightKg ? (
        <p className="-mt-2 w-[calc(50%-6px)] text-center type-caption text-muted-foreground tabular-nums">{t('lighter.was', { weight: formatWeight(fmt, weekKg, weightUnit) })}</p>
      ) : null}
      {oneDumbbell ? <p className="-mt-2 w-[calc(50%-6px)] text-center type-caption text-muted-foreground">{t('session.oneDumbbell', { unit: weightUnit })}</p> : null}
      {tracking === 'bodyweight_reps' && !segment ? <p className="type-caption text-muted-foreground">{t('session.extraWeight')}</p> : null}
      {rir === null || segment ? null : <RirPicker ground="card" value={rir} onChange={setRir} />}
      <ActiveNote row={rows.find((row) => row.state === 'active')} dropTo={dropTo} restPauseSeconds={restPauseSeconds} />
      {segment ? null : <SetHints previous={previous} basis={basis} note={note} range={range} hint={hint} weightKg={weightKg} exerciseId={exercise?.id ?? null} />}
      {/* Vendi i pragut të rekordit, që vjen me peshën. */}
      {pending && previous && !segment && tracking === 'weight_reps' ? <div aria-hidden className="h-[30px] border-t border-border" /> : null}
    </div>
  )

  return (
    <>
      <main className="flex flex-1 touch-pan-y flex-col gap-3 px-4 pt-1" {...swipe}>
        <Dots {...dots} />
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 flex-1 flex-col">
            {group ? <p className="mb-1 type-label text-ember-text tabular-nums">{group}</p> : null}
            <h1 className="type-display-l">{exerciseName}</h1>
            {todayOnly ? <SwapBadge /> : null}
            <p className="mt-1 type-body text-muted-foreground tabular-nums">
              {viewing ? (
                <span>{t('session.doneSubtitle', { done, sets, target: targetText(target, texts) })}</span>
              ) : (
                <>
                  <span>{subtitle}</span>
                  {!segment && restSeconds > 0 ? <span> · {t('session.restSeconds', { seconds: restSeconds })}</span> : null}
                </>
              )}
            </p>
          </div>
          {/* Njëri nën tjetrin: një emër i gjatë mban gjerësinë që kishte. */}
          <div className="flex shrink-0 flex-col">
            {guide.hasMotion ? (
              <Button
                variant="secondary"
                ground="page"
                size="icon"
                aria-expanded={!folded}
                aria-label={t(folded ? 'session.guide.show' : 'session.guide.hide')}
                onClick={() => onFold(!folded)}
              >
                <Icon name={folded ? 'chevron-poshte' : 'chevron-lart'} size={20} />
              </Button>
            ) : null}
            {exercise && !exercise.note ? (
              <Button variant="ghost" size="icon" aria-haspopup="dialog" aria-label={t('note.add')} onClick={onNote} className="text-muted-foreground">
                <Icon name="shenimi" size={20} />
              </Button>
            ) : null}
          </div>
        </div>

        {exercise?.note ? <NoteLine note={exercise.note} onOpen={onNote} className="-my-2" /> : null}
        {keep}
        {guided ? <WarmupFlowRow sessionId={sessionId} joined={warmup.length > 0 || warmupHeld} /> : null}
        {warmup.length ? <WarmupRow sets={warmup} marks={warmupMarks} unit={weightUnit} joined={guided} onOpen={() => setParams({ ngrohja: '1' })} /> : null}
        {!warmup.length && warmupHeld ? <div aria-hidden data-warmup-held className={cn(surfaceClass, 'h-row shrink-0 rounded-lg', guided && 'rounded-t-none border-t-border')} /> : null}
        {exercise ? <SessionGuide exercise={exercise} folded={folded} onFold={onFold} onVideo={onVideo} /> : null}
        {round && !viewing && !segment ? <p className="type-caption text-muted-foreground tabular-nums">{round}</p> : null}

        <SetTable
          rows={rows}
          tracking={tracking}
          target={target}
          records={records}
          dropTo={dropTo}
          restPauseSeconds={restPauseSeconds}
          active={viewing ? undefined : card}
          onEdit={onEdit}
        />
        {setCount}
      </main>

      {viewing ? (
        <SessionFooter>
          {notice}
          {continueTo ? (
            <Button variant="secondary" ground="page" size="xl" onClick={onContinue}>
              {t('session.continueTo', { exercise: continueTo })}
            </Button>
          ) : (
            <Button variant="primary" size="xl" disabled={busy} onClick={onReview}>
              {t('session.review.open')}
            </Button>
          )}
        </SessionFooter>
      ) : (
      <SessionFooter>
        {notice}
        {timed ? (
          <HoldButtons
            timer={hold}
            setNumber={setNumber}
            seconds={seconds}
            disabled={busy}
            onSave={() => {
              if (!ready()) return
              setDrafts.clear(draftKey)
              onSave({ weightKg, reps: null, seconds, rir })
            }}
          />
        ) : (
          <Button
            variant="primary"
            size="xl"
            disabled={busy || pending || reps < 1 || needsWeight}
            aria-describedby={needsWeight ? weightNeededId : undefined}
            onClick={() => {
              // Sa numëron, prekja e parë vetëm e ndal: numri shihet te stepper-i para se të ruhet.
              if (rhythm.view) return stopRhythm()
              if (!ready()) return
              setDrafts.clear(draftKey)
              onSave({ weightKg, reps, seconds: null, rir })
            }}
          >
            {t(segment ? 'session.saveSegment' : 'session.save')}
          </Button>
        )}
        {needsWeight ? (
          <p id={weightNeededId} className="text-center type-caption text-muted-foreground">
            {t('session.weightNeeded')}
          </p>
        ) : null}
        {onSkipSegment ? (
          <Button variant="ghost" disabled={busy} onClick={() => ready() && onSkipSegment()}>
            {t('session.skipSegment')}
          </Button>
        ) : null}
      </SessionFooter>
      )}

      {params.has('shufra') && barSheetReady && barKg != null && exercise ? <BarSheet exerciseId={exercise.id} barKg={barKg} split={split} onClose={() => navigate(-1)} /> : null}
      {params.has('ngrohja') && warmup.length ? (
        <WarmupSheet sets={warmup} marks={warmupMarks} workKg={weightKg} barKg={onBar && barKg ? barKg : null} unit={weightUnit} onClose={() => navigate(-1)} />
      ) : null}
      {editing === 'pesha' || editing === 'perseritjet' || editing === 'sekondat' ? (
        <KeypadSheet
          kind={editing === 'pesha' ? 'weight' : editing === 'sekondat' ? 'seconds' : 'reps'}
          description={editing === 'pesha' && oneDumbbell ? `${keypadFor} · ${t('session.oneDumbbell', { unit: weightUnit })}` : keypadFor}
          value={editing === 'pesha' ? weightKg : editing === 'sekondat' ? seconds : reps}
          step={editing === 'pesha' ? step : editing === 'sekondat' ? 5 : 1}
          plates={editing === 'pesha' && exercise?.equipment === 'barbell'}
          exerciseId={exercise?.id ?? null}
          chips={keypadChips(editing, previous, weekWeightKg, texts.t)}
          onSave={(value) => {
            if (editing === 'pesha') setWeight(clamp(value))
            else if (editing === 'sekondat') changeSeconds(clamp(Math.round(value), 3600))
            else setReps(clamp(Math.round(value), MAX_REPS))
            navigate(-1)
          }}
          onClose={() => navigate(-1)}
        />
      ) : null}
    </>
  )
}

/** Pikat e ushtrimeve poshtë kreut (bordi "Seanca"): i shfaquri vijë prushi, të bërët gri; dekor, lista i thotë me fjalë. */
function Dots({ count, shown, done }: { count: number; shown: number; done: boolean[] }) {
  if (count < 2) return null
  return (
    <div aria-hidden className="flex justify-center gap-1.5 pb-0.5">
      {Array.from({ length: count }, (_, index) => (
        <span
          key={index}
          className={cn('h-1.5 rounded-pill transition-[width] duration-150 ease-out', index === shown ? 'w-5 bg-ember' : cn('w-1.5', done[index] ? 'bg-muted-foreground' : 'bg-subtle'))}
        />
      ))}
    </div>
  )
}

/**
 * Rrëshqitja anash te fleta e ushtrimit (V58): mbi 56 px dhe më shumë anash se lart-poshtë çon te ushtrimi
 * tjetër ose i mëparshmi. Fotot e lëvizjes kanë rrëshqitjen e tyre (fillimi → fundi), ndaj nuk e nisin.
 */
function useSwipe(onSwipe: (direction: -1 | 1) => void) {
  const start = useRef<{ x: number; y: number } | null>(null)
  return {
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      const target = event.target as HTMLElement
      start.current = target.closest('[data-motion-stage], input, [role="dialog"]') ? null : { x: event.clientX, y: event.clientY }
    },
    onPointerUp: (event: PointerEvent<HTMLElement>) => {
      const from = start.current
      start.current = null
      if (!from) return
      const dx = event.clientX - from.x
      const dy = event.clientY - from.y
      if (Math.abs(dx) >= 56 && Math.abs(dx) > Math.abs(dy) * 1.5) onSwipe(dx < 0 ? 1 : -1)
    },
    onPointerCancel: () => {
      start.current = null
    },
  }
}

/** Çipat e tastierës: "Herën e kaluar" dhe "Pesha e javës" për peshën, "Herën e kaluar" për përsëritjet. */
function keypadChips(field: 'pesha' | 'perseritjet' | 'sekondat', previous: Reference | null, weekWeightKg: number | null, t: I18n['t']): KeypadChip[] {
  const chips: KeypadChip[] = []
  if (field === 'pesha') {
    if (previous?.weightKg) chips.push({ label: referenceLabel(previous, t), value: previous.weightKg })
    if (weekWeightKg) chips.push({ label: t('session.keypad.week'), value: weekWeightKg })
  } else if (field === 'perseritjet' && previous?.reps) chips.push({ label: referenceLabel(previous, t), value: previous.reps })
  else if (field === 'sekondat' && previous?.seconds) chips.push({ label: referenceLabel(previous, t), value: previous.seconds })
  return chips
}

/**
 * Kreu i kartës aktive: "Seti 3" (ose "Seti 4 · rest-pause") dhe "Herën e kaluar · 60 × 9 · +2,5 kg". Te ushtrimi pa
 * histori djathtas rri nga vjen pesha (V212): një rresht më vete mbi RIR-in e shtynte atë nën butonin e ngjitur.
 */
function ActiveHeader({
  setNumber,
  segment,
  previous,
  weightKg,
  tracking,
  lighter,
  source,
  sourceHidden,
  action,
}: {
  action: ReactNode
  setNumber: number
  segment: Technique['type'] | null
  previous: Reference | null
  weightKg: number | null
  tracking: Tracking
  /** Seancë ose javë e lehtë: pesha është ulur me qëllim, ndaj "−5 kg" nuk është lajm. */
  lighter: boolean
  source: string | null
  sourceHidden: boolean
}) {
  const { t, fmt } = useI18n()
  const weightUnit = useWeightUnit()
  const value = previousText(previous, tracking, fmt)
  const name = referenceLabel(previous, t)
  const change = weightKg && previous?.weightKg ? Math.round((weightKg - previous.weightKg) * 100) / 100 : 0
  const diff = lighter && change < 0 ? 0 : change
  const label = segment
    ? t('session.review.setTag', { set: setNumber, technique: t(segment === 'drop_set' ? 'session.chip.dropSet' : 'session.chip.restPause') })
    : t('session.setLabel', { set: setNumber })
  return (
    <div className="flex items-baseline justify-between gap-2">
      <span className="flex shrink-0 items-center gap-2">
        <span className="type-title">{label}</span>
        {action}
      </span>
      {value ? (
        <span className="min-w-0 text-right text-[13px] leading-[1.35] text-muted-foreground tabular-nums">
          {t('later.previous', { reference: name, value })}
          {diff !== 0 ? (
            <>
              {' · '}
              <span className="font-semibold text-data">
                {diff > 0 ? '+' : '−'}
                {formatWeight(fmt, Math.abs(diff), weightUnit)}
              </span>
            </>
          ) : null}
        </span>
      ) : source ? (
        <p className={cn('min-w-0 text-right text-[13px] leading-[1.35] text-muted-foreground tabular-nums', sourceHidden && 'invisible')}>{source}</p>
      ) : null}
    </div>
  )
}

/**
 * Poshtë numrave të setit aktiv: pa referencë, si të zgjidhet pesha; kur hapi i pajisjes është i madh, përsëritjet që sjellin
 * shtesën (V168g); pastaj pragu i rekordit (`recordHint`) me kupën (0.23, §0.3c).
 */
function SetHints({ previous, basis, note, range, hint, weightKg, exerciseId }: { exerciseId: string | null; previous: Reference | null; basis: WeightBasis | null; note: string | null; range: string | null; hint: RecordHint | null; weightKg: number }) {
  const { t, fmt } = useI18n()
  const weightUnit = useWeightUnit()
  const choose = !previous && !note && basis?.kind === 'choose' && range ? t('session.choose', { range }) : null
  // Pa 1RM java me përqindje s'ka peshë (V254): udhëzimi hap fletën te faqja e ushtrimit dhe mbrapa kthen këtu.
  const needsOneRm = basis?.kind === 'needs_one_rm' && exerciseId
  const goal =
    (basis?.kind === 'phase' || basis?.kind === 'progression') && basis.repsFirst && basis.repsTarget && basis.lastKg === weightKg
      ? t('session.repsFirst', { reps: basis.repsTarget, increment: formatWeight(fmt, basis.incrementKg, weightUnit) })
      : null
  // Propozimi u ndal te dumbbell-i më i rëndë i palestrës (V227d).
  const heaviest = basis?.kind === 'gym_max' && basis.maxKg === weightKg ? t('gym.heaviest') : null
  if (!choose && !needsOneRm && !goal && !hint && !heaviest) return null
  const e1rm = hint ? formatWeight(fmt, hint.e1rmKg, weightUnit, { maxDigits: 1 }) : ''
  return (
    <section aria-label={previous?.kind === 'previous_block' ? t('later.rows', { reference: referenceLabel(previous, t) }) : t('session.rows')} className="flex flex-col gap-1 border-t border-border pt-2.5 text-sm leading-[1.35]">
      {choose ? <p className="text-muted-foreground">{choose}</p> : null}
      {needsOneRm ? (
        <Link to={`/ushtrimi/${exerciseId}?ndrysho=1rm`} className="flex min-h-touch items-center font-semibold text-ember-text underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground">
          {t('session.needsOneRm')}
        </Link>
      ) : null}
      {goal ? <p className="text-muted-foreground tabular-nums">{goal}</p> : null}
      {heaviest ? <p className="text-muted-foreground">{heaviest}</p> : null}
      {hint ? (
        <p className="flex items-center justify-between gap-3">
          <span className="flex shrink-0 items-center gap-1.5 text-muted-foreground">
            <Icon name="kupa" size={16} className="text-ember-text" />
            {t('session.record.label')}
          </span>
          <span className="min-w-0 text-right tabular-nums">
            {hint.kind === 'reps' ? t('session.record.reps', { count: hint.reps, e1rm }) : t('session.record.any', { e1rm })}
          </span>
        </p>
      ) : null}
    </section>
  )
}

/**
 * "Kontrollo setet" (SPEC §0.3g, V58; bordi "Mbyllja · Kontrollo"): para "Mbyll stërvitjen", minutat, setet
 * dhe ushtrimet, rekordet e seancës (e1RM-ja, si te mbyllja) dhe çdo ushtrim me setet e tij, që preken për
 * t'u ndryshuar. "Mbyll stërvitjen" e mbyll si më parë; "Kthehu te seanca" kthen te ushtrimi.
 */
function ReviewView({
  progress,
  sets,
  exercises,
  history,
  sessionId,
  minutes,
  busy,
  notice,
  onEdit,
  onFinish,
  onAdd,
  more,
  onBack,
  free,
}: {
  progress: SessionProgress
  sets: SetRecord[]
  exercises: TrainingSnapshot['exercises']
  history: HistorySet[]
  sessionId: string
  minutes: number
  busy: boolean
  notice: ReactNode
  onEdit: (set: SetRecord) => void
  onFinish: () => void
  free: boolean
  /** Stërvitja e lirë me të gjitha setet e bëra: veprimi kryesor është ushtrimi tjetër, jo mbyllja. */
  onAdd?: () => void
  /** "Edhe një set" dhe "Shto ushtrim" (V241), kur të gjitha setet janë bërë. */
  more: ReactNode
  onBack: () => void
}) {
  const texts = useI18n()
  const { t, fmt } = texts
  const bests = sessionBests(history, sessionId)
  const weightRecords = sessionWeightRecords(history, sessionId)
  const recordIds = new Set(bests.map((record) => record.setId))
  // Ushtrimet e bëra, si te Historiku: edhe ai që u ndërrua në mes (V251e).
  const worked = new Set(sets.map((set) => set.exerciseId)).size
  // Pa asnjë set seanca e programit nuk mbyllet si e bërë (V251b).
  const cancels = sets.length === 0 && !free && !onAdd
  const sections = progress.slots.flatMap((entry, index) => {
    const parts = setsByExercise(
      entry.slot.exerciseId,
      sets.filter((set) => set.slotId === entry.slot.slotId),
    )
    // Ushtrimi i slotit del edhe pa sete, përveç kur sloti u mbush me të mëparshmin.
    const shown = parts.filter((part, at) => part.sets.length > 0 || at < parts.length - 1 || parts.length === 1 || entry.done < entry.slot.sets)
    return shown.map((part, at) => ({ key: `${entry.slot.slotId}:${part.exerciseId}`, number: at === 0 ? index + 1 : null, name: exercises[part.exerciseId]?.name ?? '', mine: part.sets }))
  })
  const remaining = progress.totalSets - progress.doneSets
  const done = progress.doneSets + progress.extraSets
  return (
    <>
      <main className="flex flex-1 flex-col gap-3 px-4 pt-1 pb-3">
        <h1 className="type-display-l">{t(onAdd ? 'free.next.title' : 'session.review.title')}</h1>
        <div className="grid grid-cols-3 gap-2">
          <StatTile label={t('session.review.minutes')} value={fmt.number(minutes)} ariaLabel={t('session.review.minutesSpoken', { count: minutes })} />
          <StatTile label={t('session.review.sets', { count: done })} value={fmt.number(done)} ariaLabel={t('session.review.setsSpoken', { count: done })} />
          <StatTile label={t('session.review.exercises', { count: worked })} value={fmt.number(worked)} ariaLabel={t('session.review.exercisesSpoken', { count: worked })} />
        </div>
        <p className="flex items-start gap-1.5 type-caption text-muted-foreground">
          {bests.length ? <Icon name="kupa" size={16} className="mt-0.5 shrink-0 text-ember-text" /> : null}
          <span>
            {t('session.review.intro', { count: bests.length })}
            {remaining > 0 ? ` ${t('session.review.remaining', { count: remaining })}` : null}
          </span>
        </p>
        {more}
        <ol className="flex flex-col gap-2.5">
          {sections.map(({ key, number, name, mine }) => {
            return (
              <li key={key}>
                <section aria-label={name} className={cn(surfaceClass, 'flex flex-col overflow-hidden rounded-lg')}>
                  <div className="flex items-baseline justify-between gap-2 px-3 pt-2.5 pb-1.5">
                    <h2 className="min-w-0 type-title">
                      {number === null ? null : <span className="mr-2 text-muted-foreground tabular-nums">{fmt.number(number)}</span>}
                      {name}
                    </h2>
                    <span className="shrink-0 type-caption text-muted-foreground tabular-nums">{mine.length ? t('session.sets', { count: mine.length }) : t('session.review.noSets')}</span>
                  </div>
                  {mine.length ? (
                    <ul className="flex flex-col divide-y divide-border border-t border-border">
                      {mine.map((set) => {
                        const record = recordIds.has(set.id)
                        const heaviest = weightRecords.get(set.id)
                        const technique = set.technique === 'drop_set' ? t('session.chip.dropSet') : set.technique === 'rest_pause' ? t('session.chip.restPause') : null
                        const label = technique ? t('session.review.setTag', { set: set.setNumber, technique }) : t('session.setLabel', { set: set.setNumber })
                        const content = (
                          <>
                            <span className={cn('flex min-w-0 items-center gap-1.5 text-sm leading-[1.35]', record ? 'font-semibold text-ember-text' : 'text-muted-foreground')}>
                              <span className="truncate">{label}</span>
                              {record ? <Icon name="kupa" size={14} className="shrink-0" /> : null}
                            </span>
                            <span className="ml-auto font-display text-lg font-bold whitespace-nowrap tabular-nums">{setValue(set, texts)}</span>
                          </>
                        )
                        return (
                          <li key={set.id}>
                            {editable(set) ? (
                              <button
                                type="button"
                                aria-label={t(record ? 'session.chip.editRecord' : 'session.chip.edit', { set: set.setNumber, value: setValue(set, texts, { unit: true }) })}
                                onClick={() => onEdit(set)}
                                className={cn('flex min-h-touch w-full items-center gap-2 px-3 py-1.5 text-left', record ? 'bg-insight' : null)}
                              >
                                {content}
                                <Icon name="chevron-djathtas" size={16} className="shrink-0 text-muted-foreground" />
                              </button>
                            ) : (
                              <div className={cn('flex min-h-touch items-center gap-2 px-3 py-1.5', record ? 'bg-insight' : null)}>{content}</div>
                            )}
                            {heaviest ? <WeightRecordLine record={heaviest} className="px-3 pb-2" /> : null}
                          </li>
                        )
                      })}
                    </ul>
                  ) : null}
                </section>
              </li>
            )
          })}
        </ol>
      </main>
      <SessionFooter>
        {notice}
        <Button variant={cancels ? 'secondary' : 'primary'} size="xl" disabled={busy} onClick={onAdd ?? onFinish}>
          {t(onAdd ? 'free.add' : cancels ? 'session.cancel' : 'session.finish')}
        </Button>
        <Button variant="secondary" ground="page" size="lg" disabled={busy} onClick={onAdd ? onFinish : onBack}>
          {t(onAdd ? 'session.finish' : 'session.review.back')}
        </Button>
      </SessionFooter>
    </>
  )
}

/** Seti që vjen pas pushimit, siç e tregon pushimi. */
interface RestNext {
  /** Sloti, numri dhe segmenti: butoni i ruajtjes merr një çelës të ri për çdo set (roja e prekjes). */
  key: string
  exercise: ExerciseRecord | null
  slot: PlannedSlot
  setNumber: number
  segment: Technique['type'] | null
  /** Seti i parë i një ushtrimi tjetër: lëvizja dhe sinjalet e tij në vend të tabelës. */
  newExercise: boolean
  weightKg: number | null
  /** Përsëritjet e propozuara; null te ushtrimet me kohë. */
  reps: number | null
  tracking: Tracking
  rows: SetRow<SetRecord>[]
  dropTo: number | null
  restPauseSeconds: number | null
  /** Pa peshë (ushtrim pa histori) seti shkruhet te ekrani i setit, jo nga pushimi. */
  canSave: boolean
  /** Nga vjen pesha e setit që vjen, kur është vlerësim (V212). */
  note: string | null
}

/**
 * Pushimi (SPEC §0.3c, §0.3g; bordet "Pushimi · Zhbëj" dhe "Pushimi · ushtrimi i ri"): unaza, −15 / +15 dhe
 * "Kapërce", pastaj seti që vjen. Kur është i të njëjtit ushtrim, tabela e tij me setet që preken për t'u
 * ndryshuar; kur është një ushtrim tjetër, lëvizja dhe 3 sinjalet e tij. "Ruaj setin N" ruan setin që vjen
 * me vlerat e propozuara (si njoftimi i seancës) dhe e mbyll pushimin. Lexuesi i ekranit dëgjon "Seti 1 u
 * ruajt" kur seti erdhi nga njoftimi (pa "Zhbëj").
 */
function RestView({
  rest,
  saved,
  next,
  records,
  weightRecord,
  notice,
  exercise,
  banner,
  onBannerDone,
  onEdit,
  onNote,
  onSave,
  onClock,
  more,
  free,
}: {
  rest: ReturnType<typeof useRestTimer>
  /** Ushtrimi i setit të fundit ("A e dije?" i ushtrimit aktual). */
  exercise: string | null
  /** Seti i fundit, për lexuesin e ekranit; null kur e thotë "Zhbëj". */
  saved: SetRecord | null
  next: RestNext | null
  /** Setet që ishin rekord në kohën e tyre (`sessionSetRecords`). */
  records: ReadonlyMap<string, SetRecordResult>
  /** Seti i fundit ngriti peshën më të madhe për ato përsëritje, pa rekord e1RM. */
  weightRecord: WeightRecord | null
  /** "Zhbëj" për setin e sapo ruajtur. */
  notice: ReactNode
  /** Rekordi i setit të sapo ruajtur: banderola del poshtë rrethit (V144). */
  banner: BannerRecord | null
  onBannerDone: () => void
  onEdit: (set: SetRecord) => void
  onNote: (exerciseId: string) => void
  /** Pa numër: vlerat e propozuara; me numër: ato përsëritje (V170). */
  onSave: (reps?: number) => void
  onClock: () => void
  /** "Edhe një set" pas setit të fundit të ushtrimit (V241b). */
  more: ReactNode
  /** Stërvitja e lirë, kur s'ka set të radhës. */
  free: { onAdd: () => void; onReview: () => void } | null
}) {
  const texts = useI18n()
  const weightUnit = useWeightUnit()
  const { t, fmt } = texts
  const size = 168
  const radius = 76
  const length = 2 * Math.PI * radius
  const fraction = rest.total > 0 ? rest.remaining / rest.total : 0
  // Tri sekondat e fundit: numri pulson dhe telefoni dridhet lehtë (V141).
  const countdown = useRestCountdown<HTMLSpanElement>(countdownBeat(rest.remaining, rest.running))
  const target = next ? (next.segment ? null : targetShort(next.slot.target, fmt)) : null
  const oneDumbbell = next !== null && next.tracking === 'weight_reps' && next.exercise !== null && perDumbbell(next.exercise)
  const thenLabel = next
    ? next.segment
      ? t('session.review.setTag', { set: next.setNumber, technique: t(next.segment === 'drop_set' ? 'session.chip.dropSet' : 'session.chip.restPause') })
      : t('session.rest.then', { set: next.setNumber, sets: next.slot.sets })
    : null
  // "Herën e kaluar"-i i setit që vjen, si te seti: rreshti aktiv i tabelës.
  return (
    <>
      <main className="flex flex-1 flex-col gap-3 px-4 pt-1 pb-3">
        <h1 className="sr-only">{t('session.rest.label')}</h1>
        <p aria-live="polite" className="sr-only">
          {saved ? t('session.rest.saved', { set: saved.setNumber, value: setValue(saved, texts) }) : null}
        </p>

        <div
          role="timer"
          aria-label={t('session.rest.spoken', { left: spokenDuration(rest.remaining, t), total: spokenDuration(rest.total, t) })}
          className="relative size-[168px] shrink-0 self-center"
        >
          <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden className="absolute inset-0">
            <circle cx={size / 2} cy={size / 2} r={radius} fill="none" strokeWidth={10} className="stroke-track" />
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              strokeWidth={10}
              strokeLinecap="round"
              strokeDasharray={`${fraction * length} ${length}`}
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
              className="stroke-ember-text transition-[stroke-dasharray] duration-200"
            />
          </svg>
          <div aria-hidden className="absolute inset-0 flex flex-col items-center justify-center gap-1">
            <span className="type-label text-muted-foreground">{t('session.rest.label')}</span>
            <span ref={countdown} className="font-display text-[64px] leading-[0.85] font-extrabold tabular-nums">
              {clock(rest.remaining)}
            </span>
            <span className="type-caption text-muted-foreground tabular-nums">{t('session.rest.of', { total: clock(rest.total) })}</span>
          </div>
        </div>

        {/* "Rekord i ri" (V144): poshtë rrethit dhe mbi butonat, në rrjedhë, pa mbuluar asgjë nga rrethi. */}
        <RecordBanner inline banner={banner} onDone={onBannerDone} />
        {weightRecord ? <WeightRecordLine record={weightRecord} exercise={exercise ?? undefined} className="text-center" /> : null}

        <div className="grid grid-cols-3 gap-2">
          <Button variant="secondary" ground="page" size="lg" aria-label={t('session.rest.less')} className="px-0 text-xl tabular-nums" onClick={() => rest.add(-15)}>
            <span className="normal-case">−{fmt.unit(15, 's')}</span>
          </Button>
          <Button variant="secondary" ground="page" size="lg" aria-label={t('session.rest.more')} className="px-0 text-xl tabular-nums" onClick={() => rest.add(15)}>
            <span className="normal-case">+{fmt.unit(15, 's')}</span>
          </Button>
          <Button variant="secondary" ground="page" size="lg" className="px-0 text-xl" onClick={() => rest.skip()}>
            {t('session.rest.skip')}
          </Button>
        </div>
        {more}

        {/* Nga vjen pesha (V212), para kartës: poshtë saj mbetej nën butonat e ngjitur. */}
        {next?.note ? <p className="type-caption text-muted-foreground tabular-nums">{next.note}</p> : null}

        {next && next.newExercise ? (
          <NewExerciseCard next={next} target={target} onNote={onNote} />
        ) : next ? (
          <>
            <p className="flex items-baseline justify-between gap-3">
              <span className="type-label text-muted-foreground">{thenLabel}</span>
              {next.weightKg && target ? (
                <span className="tabular-nums">
                  <span className="font-display text-xl font-bold">{formatWeightNumber(fmt, next.weightKg, weightUnit)}</span>{' '}
                  <span className="text-sm text-muted-foreground">{t('session.rest.loadTail', { target, unit: weightUnit })}</span>
                </span>
              ) : target ? (
                <span className="font-display text-xl font-bold tabular-nums">{target}</span>
              ) : null}
            </p>
            {oneDumbbell && next.weightKg && target ? <p className="-mt-2 text-right type-caption text-muted-foreground">{t('session.oneDumbbellShort')}</p> : null}
            <section aria-labelledby="rest-table-title" className={cn(surfaceClass, 'flex flex-col gap-2 rounded-lg p-2.5')}>
              <div className="flex items-baseline justify-between gap-2 px-1">
                <h2 id="rest-table-title" className="type-title">
                  {next.exercise?.name ?? ''}
                </h2>
                <span className="type-caption text-muted-foreground">{t('session.rest.tapToEdit')}</span>
              </div>
              <SetTable
                rows={next.rows}
                tracking={next.tracking}
                target={next.slot.target}
                records={records}
                dropTo={next.dropTo}
                restPauseSeconds={next.restPauseSeconds}
                compact
                onEdit={onEdit}
              />
            </section>
          </>
        ) : null}

        {/* "A e dije?" (§0.3e, V170): një fakt i ushtrimit aktual, i fundit, pas setit që vjen. */}
        <RestFactCard exercise={exercise} />
      </main>
      {notice || (next && next.canSave) || (!next && free) ? (
        <SessionFooter>
          {notice}
          {!next && free ? (
            <>
              <Button variant="primary" size="xl" onClick={free.onAdd}>
                {t('free.add')}
              </Button>
              <Button variant="secondary" ground="page" size="lg" onClick={free.onReview}>
                {t('session.finish')}
              </Button>
            </>
          ) : null}
          {next && next.canSave ? <RestSave key={next.key} next={next} onSave={onSave} onClock={onClock} /> : null}
        </SessionFooter>
      ) : null}
    </>
  )
}

/**
 * "Ruaj setin 2 · 24 kg × 9" te pushimi, dhe mbi të katër numra për përsëritjet e vërteta (V170). Një rojë
 * për të gjithë, sepse butonat dalin aty ku ishte "Ruaj setin" dhe prekja e dytë s'duhet të ruajë setin tjetër.
 * Ushtrimet me kohë kanë vetëm butonin kryesor, që çon te kronometri (V211).
 */
function RestSave({ next, onSave, onClock }: { next: RestNext; onSave: (reps?: number) => void; onClock: () => void }) {
  const ready = useTapGuard()
  const texts = useI18n()
  const { t, fmt } = texts
  const { segment, setNumber, reps, tracking } = next
  // Segmenti i peshës së trupit ruhet pa peshë (`save`), ndaj as teksti s'e thotë.
  const weightKg = segment && tracking !== 'weight_reps' ? null : next.weightKg
  const valueOf = (count: number) => setValue({ weightKg, reps: count, seconds: null, segments: [] }, texts, { unit: true })
  const save = (count?: number) => {
    if (ready()) onSave(count)
  }
  const choices = reps === null ? [] : [-2, -1, 1, 2].map((change) => reps + change).filter((count) => count >= 1)
  if (tracking === 'timed') {
    return (
      <Button variant="primary" size="xl" className="tabular-nums" onClick={() => ready() && onClock()}>
        {t('session.rest.toClock', { set: setNumber })}
      </Button>
    )
  }
  return (
    <>
      {choices.length ? (
        <div role="group" aria-label={t('later.orWith')} className="flex flex-col gap-1.5">
          <span aria-hidden className="type-caption text-muted-foreground">
            {t('later.orWith')}
          </span>
          <div className="grid auto-cols-fr grid-flow-col gap-2">
            {choices.map((count) => (
              <Button
                key={count}
                variant="secondary"
                ground="page"
                size="lg"
                className="px-0 text-xl tabular-nums"
                aria-label={segment ? t('later.saveSegmentWith', { value: valueOf(count) }) : t('later.saveWith', { set: setNumber, value: valueOf(count) })}
                onClick={() => save(count)}
              >
                {fmt.number(count)}
              </Button>
            ))}
          </div>
        </div>
      ) : null}
      <Button variant="primary" size="xl" className="tabular-nums" onClick={() => save()}>
        {reps === null
          ? segment
            ? t('session.saveSegment')
            : t('session.rest.saveNext', { set: setNumber })
          : segment
            ? t('later.saveSegment', { value: valueOf(reps) })
            : t('later.save', { set: setNumber, value: valueOf(reps) })}
      </Button>
    </>
  )
}

/** Ushtrimi i ri pas pushimit (bordi "Pushimi · ushtrimi i ri"): "Pastaj", emri, seti, lëvizja me tempon dhe 3 sinjalet. */
function NewExerciseCard({ next, target, onNote }: { next: RestNext; target: string | null; onNote: (exerciseId: string) => void }) {
  const { t, fmt } = useI18n()
  const weightUnit = useWeightUnit()
  const exercise = next.exercise
  const { guide, cues, hasMotion } = useSessionGuide(exercise ?? undefined)
  const load = next.weightKg && target ? `${formatWeight(fmt, next.weightKg, weightUnit)} × ${target}` : target
  return (
    <section aria-labelledby="rest-next-title" className={cn(surfaceClass, 'flex flex-col gap-3 rounded-lg p-3')}>
      <div className="flex flex-col gap-0.5">
        <span className="type-label text-muted-foreground">{t('session.next')}</span>
        <h2 id="rest-next-title" className="type-title">
          {exercise?.name ?? ''}
        </h2>
        <span className="type-caption text-muted-foreground tabular-nums">
          {t('session.setOf', { set: next.setNumber, sets: next.slot.sets, target: load ?? '' })}
          {next.weightKg && next.tracking === 'weight_reps' && exercise && perDumbbell(exercise) ? ` · ${t('session.oneDumbbellShort')}` : null}
        </span>
      </div>
      {/* Shënimi i tij (V182) duhet tani, kur karrigia vendoset para setit të parë. */}
      {exercise?.note ? <NoteLine note={exercise.note} onOpen={() => onNote(exercise.id)} className="-my-1.5" /> : null}
      {exercise && hasMotion ? (
        <div className="-mx-3">
          <ExerciseMotion
            libraryId={exercise.libraryId}
            name={exercise.name}
            tempo={tempoOf(guide?.tempo)}
            showTempo={!guide || guide.tempo !== null}
            stageClassName="aspect-auto h-[132px]"
            overlay={
              <span className="pointer-events-none absolute top-2 left-2 rounded-sm bg-background/80 px-2 py-0.5 text-xs font-semibold text-foreground">
                {t('session.rest.newExercise')}
              </span>
            }
          />
        </div>
      ) : null}
      {cues.length ? <CueList cues={cues} numbered /> : null}
    </section>
  )
}

/** Fleta "Ndrysho setin" për një set të seancës së hapur, me hapin e pajisjes dhe RIR-in kur receta e kërkon. */
function EditSavedSet({
  set,
  snapshot,
  history,
  record,
  onRemove,
  onClose,
}: {
  set: SetRecord
  snapshot: TrainingSnapshot
  history: TrainingHistory
  record: boolean
  /** "Fshi setin", vetëm te stërvitja e lirë. */
  onRemove?: (set: SetRecord) => Promise<void>
  onClose: () => void
}) {
  const { t } = useI18n()
  const weightUnit = useWeightUnit()
  const exercise = snapshot.exercises[set.exerciseId]
  const target = snapshot.plan.slots.find((slot) => slot.slotId === set.slotId)?.target
  return (
    <EditSetSheet
      key={set.id}
      set={{ id: set.id, setNumber: set.setNumber, weightKg: set.weightKg, reps: set.reps, seconds: set.seconds, rir: set.rir, record }}
      description={exercise?.name ?? ''}
      step={exercise ? weightStep(exercise.equipment, weightUnit, history.weightSteps) : weightUnit === 'lb' ? 5 : 2.5}
      showRir={set.rir !== null || (target?.kind === 'reps' && target.rir !== undefined)}
      history={history.sets}
      remove={
        onRemove && {
          label: t('history.delete.set'),
          lines: [t('free.set.deleteText', { n: set.setNumber })],
          confirm: t('history.delete.setYes'),
          onConfirm: () => onRemove(set),
        }
      }
      onClose={onClose}
    />
  )
}
