// Intervalet e kardios (V235): protokolli si fazat, dhe numërimi si vlerë, pa UI. Vendi vjen nga koha e vërtetë
// (kur u prek "Nis", pauzat dhe fazat e kaluara), jo nga goditjet e `setInterval`: ekrani i kyçur, dalja nga faqja
// ose app-i i mbyllur nuk e humbin. Gjendja ruhet e tëra si JSON në telefon.

export interface IntervalProtocol {
  /** Sekondat e punës. */
  work: number
  /** Sekondat e pushimit (lehtë) mes dy punëve. */
  rest: number
  rounds: number
  warmup: number
  cooldown: number
}

export const PRESET_IDS = ['tabata', 'thirty', 'fourByFour'] as const
export type PresetId = (typeof PRESET_IDS)[number]
export type ProtocolId = PresetId | 'custom'

export const PRESETS: Record<PresetId, IntervalProtocol> = {
  // Tabata 1996: 7–8 herë 20 s punë me 10 s pushim.
  tabata: { work: 20, rest: 10, rounds: 8, warmup: 0, cooldown: 0 },
  thirty: { work: 30, rest: 30, rounds: 10, warmup: 0, cooldown: 0 },
  // Helgerud 2007: 4 herë 4 min me 3 min lehtë mes tyre.
  fourByFour: { work: 240, rest: 180, rounds: 4, warmup: 0, cooldown: 0 },
}

export const LIMITS = {
  work: { min: 5, max: 900, step: 5 },
  rest: { min: 0, max: 600, step: 5 },
  rounds: { min: 1, max: 50, step: 1 },
  warmup: { min: 0, max: 1200, step: 60 },
  cooldown: { min: 0, max: 1200, step: 60 },
} as const satisfies Record<keyof IntervalProtocol, { min: number; max: number; step: number }>

export const DEFAULT_CUSTOM: IntervalProtocol = { work: 40, rest: 20, rounds: 8, warmup: 300, cooldown: 180 }

/** "Gati": sekondat për të vënë telefonin para punës së parë; nuk numërohen si të bëra. */
export const READY_SECONDS = 5

/** Vlerat e ruajtura ose të shkruara, brenda kufijve; çka mungon merr parazgjedhjen. */
export function clampProtocol(raw: unknown): IntervalProtocol {
  const value = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const out = { ...DEFAULT_CUSTOM }
  for (const key of Object.keys(LIMITS) as (keyof IntervalProtocol)[]) {
    const number = value[key]
    if (typeof number === 'number' && Number.isFinite(number)) out[key] = Math.min(LIMITS[key].max, Math.max(LIMITS[key].min, Math.round(number)))
  }
  return out
}

export type PhaseKind = 'ready' | 'warmup' | 'work' | 'rest' | 'cooldown'

export interface Phase {
  kind: PhaseKind
  seconds: number
  /** Raundi (1…) te puna dhe pushimi pas saj; 0 jashtë tyre. */
  round: number
}

export function phases(protocol: IntervalProtocol): Phase[] {
  const list: Phase[] = [{ kind: 'ready', seconds: READY_SECONDS, round: 0 }]
  if (protocol.warmup > 0) list.push({ kind: 'warmup', seconds: protocol.warmup, round: 0 })
  for (let round = 1; round <= protocol.rounds; round++) {
    list.push({ kind: 'work', seconds: protocol.work, round })
    if (protocol.rest > 0 && round < protocol.rounds) list.push({ kind: 'rest', seconds: protocol.rest, round })
  }
  if (protocol.cooldown > 0) list.push({ kind: 'cooldown', seconds: protocol.cooldown, round: 0 })
  return list
}

/** Sa zgjat i tëri, pa "Gati". */
export const totalSeconds = (protocol: IntervalProtocol) => phases(protocol).reduce((sum, phase) => sum + (phase.kind === 'ready' ? 0 : phase.seconds), 0)

export interface IntervalRun {
  id: ProtocolId
  /** Ngrin kur nis: ndryshimi i "Të miat" nuk e prek numërimin që ecën. */
  protocol: IntervalProtocol
  startedAt: number
  /** Kur u ndal; null sa ecën. */
  pausedAt: number | null
  /** Gjithë pauzat e mbaruara. */
  pausedMs: number
  /** Pjesët e kapërcyera, në milisekonda të protokollit: [nga, deri). */
  skips: [number, number][]
  /** "Ndalo" përpara fundit. */
  stopped: boolean
}

export const startRun = (id: ProtocolId, protocol: IntervalProtocol, now: number): IntervalRun => ({
  id,
  protocol: { ...protocol },
  startedAt: now,
  pausedAt: null,
  pausedMs: 0,
  skips: [],
  stopped: false,
})

const spans = (protocol: IntervalProtocol) => {
  let from = 0
  return phases(protocol).map((phase) => ({ phase, from, to: (from += phase.seconds * 1000) }))
}

const skippedMs = (run: IntervalRun) => run.skips.reduce((sum, [from, to]) => sum + to - from, 0)

/** Vendi te protokolli, në milisekonda: koha e ecur plus ajo e kapërcyer, kurrë jashtë tij. */
export function position(run: IntervalRun, now: number): number {
  const end = spans(run.protocol).at(-1)!.to
  const ran = Math.max(0, (run.pausedAt ?? now) - run.startedAt - run.pausedMs)
  return Math.min(end, ran + skippedMs(run))
}

export const pauseRun = (run: IntervalRun, now: number): IntervalRun => (run.pausedAt !== null || run.stopped ? run : { ...run, pausedAt: now })

export const resumeRun = (run: IntervalRun, now: number): IntervalRun =>
  run.pausedAt === null || run.stopped ? run : { ...run, pausedAt: null, pausedMs: run.pausedMs + Math.max(0, now - run.pausedAt) }

export const stopRun = (run: IntervalRun, now: number): IntervalRun => ({ ...pauseRun(run, now), stopped: true })

export function skipPhase(run: IntervalRun, now: number): IntervalRun {
  if (run.stopped) return run
  const at = position(run, now)
  const span = spans(run.protocol).find((item) => at < item.to)
  return span ? { ...run, skips: [...run.skips, [at, span.to]] } : run
}

export interface IntervalView {
  /** Null në fund. */
  phase: Phase | null
  index: number
  next: Phase | null
  /** Sekondat që mbeten te faza dhe te i tëri (rrumbullakosur lart). */
  left: number
  totalLeft: number
  /** Pjesa e fazës që ka kaluar, 0–1. */
  ratio: number
  paused: boolean
  stopped: boolean
  done: boolean
}

export function viewAt(run: IntervalRun, now: number): IntervalView {
  const list = spans(run.protocol)
  const at = position(run, now)
  const index = list.findIndex((item) => at < item.to)
  const span = run.stopped || index < 0 ? null : list[index]
  const base = { paused: run.pausedAt !== null, stopped: run.stopped }
  if (!span) return { ...base, phase: null, index: list.length, next: null, left: 0, totalLeft: 0, ratio: 1, done: true }
  return {
    ...base,
    phase: span.phase,
    index,
    next: list[index + 1]?.phase ?? null,
    left: Math.ceil((span.to - at) / 1000),
    totalLeft: Math.ceil((list.at(-1)!.to - at) / 1000),
    ratio: (at - span.from) / (span.to - span.from),
    done: false,
  }
}

/** Koha e bërë vërtet: pa "Gati", pa pauzat dhe pa pjesët e kapërcyera. */
export function doneMs(run: IntervalRun, now: number): number {
  const at = position(run, now)
  const overlap = (from: number, to: number) => run.skips.reduce((sum, [a, b]) => sum + Math.max(0, Math.min(b, to) - Math.max(a, from)), 0)
  return spans(run.protocol).reduce((sum, { phase, from, to }) => {
    const end = Math.min(to, at)
    return phase.kind === 'ready' || end <= from ? sum : sum + end - from - overlap(from, end)
  }, 0)
}

/** Minutat për shënimin e kardios; 0 kur është nën gjysmë minute. */
export const doneMinutes = (run: IntervalRun, now: number) => Math.round(doneMs(run, now) / 60_000)

/** Minutat e një numërimi të mbaruar ose të ndalur, pa orë: i ndaluri e ka orën te `pausedAt`, i mbaruari te fundi. */
export const finalMinutes = (run: IntervalRun) => doneMinutes(run, run.pausedAt ?? Infinity)

/**
 * Kur mbaroi puna vërtet, për një numërim të mbaruar ose të ndalur: çasti i ndaljes (ose i pauzës), përndryshe nisja
 * plus pauzat dhe protokolli pa pjesët e kapërcyera.
 */
export const endedAt = (run: IntervalRun) => run.pausedAt ?? run.startedAt + run.pausedMs + spans(run.protocol).at(-1)!.to - skippedMs(run)

/**
 * Sinjali i çastit: `phase` ndryshon te çdo ndërrim fazash (dhe 'done' në fund), `count` është 3, 2 ose 1 para
 * ndërrimit. Null në pauzë dhe pas "Ndalo".
 */
export function cue(view: IntervalView): { phase: number | 'done'; count: number | null } | null {
  if (view.stopped || (view.paused && !view.done)) return null
  if (view.done) return { phase: 'done', count: null }
  return { phase: view.index, count: view.left <= 3 ? view.left : null }
}

export function isRun(value: unknown): value is IntervalRun {
  const run = value as Partial<IntervalRun> | null
  return (
    !!run &&
    typeof run.startedAt === 'number' &&
    typeof run.pausedMs === 'number' &&
    (run.pausedAt === null || typeof run.pausedAt === 'number') &&
    Array.isArray(run.skips) &&
    !!run.protocol &&
    Object.keys(LIMITS).every((key) => typeof run.protocol![key as keyof IntervalProtocol] === 'number')
  )
}
