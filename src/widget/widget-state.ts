import type { I18n } from '@/i18n'
import { programDayName } from '@/i18n/domain'
import { GLASS_ML } from '@/nutrition/water'

// Widget-i "Vrull sot" (V155, SPEC §0.3v): çfarë tregon, pa UI dhe pa bazë. JS-i i jep telefonit një pamje me tekstet
// gati në gjuhën e app-it; telefoni vetëm zgjedh pamjen e çastit dhe shton gotat e radhës (HomeWidgetState.java).
// Stërvitja ndërrohet në mesnatë, ushqimi dhe uji në ndërrimin e ditës së ushqimit (V46): pamja ka disa pjesë
// ("frames") me fillimin dhe fundin e tyre, që widget-i të jetë i saktë edhe kur app-i nuk hapet deri nesër.
// E njëjta pamje i jep tekstet edhe widget-it të vogël "Uji dhe proteina" (V255; FuelWidgetProvider.java).

/** Çfarë hap butoni kryesor: nis stërvitjen, vazhdon seancën, ose hap Sot. */
export type WidgetAction = 'start' | 'resume' | 'open'

/** Uji i një dite ushqimi: rreshti 3 dhe gotat që telefoni shton vetë kur app-i fle. */
export interface WidgetWater {
  /** Data e ditës së ushqimit dhe intervali i saj [from, until) në ms: një "+250 ml" në të numërohet këtu. */
  date: string
  from: number
  until: number
  /** Uji i regjistruar kur u bë pamja. */
  totalMl: number
  /** "Uji 1,5 nga 3,5 L" me shumën e regjistruar. */
  text: string
  /** I njëjti tekst me `{total}` në vend të litrave, për gotat që shton telefoni para se JS-i t'i zbatojë. */
  template: string
  /** "nga 3,5 L" te widget-i i vogël (V255), nën litrat që shkruan telefoni; null pa synim. */
  goal: string | null
}

/** Proteina e ditës te widget-i i vogël (V255): "120" me "nga 180 g" poshtë; pa synim vetëm "120 g". */
export interface WidgetProtein {
  label: string
  /** "Proteina 120 nga 180 g", për lexuesin e ekranit. */
  text: string
  value: string
  goal: string | null
}

export interface WidgetFrame {
  /** Çasti kur nis dhe kur mbaron kjo pjesë (ms). */
  from: number
  until: number
  /** Rreshti 1: stërvitja e sotme, ose gjendja e ditës. */
  title: string
  /** Rreshti 2; null pa objektiv proteine. */
  protein: string | null
  /** Proteina e ditës me synimin (V255); null para hapave të parë. */
  proteinDay: WidgetProtein | null
  /** Rreshti 3; null para hapave të parë. */
  water: WidgetWater | null
  action: WidgetAction
  actionLabel: string
}

export interface WidgetSnapshot {
  version: 1
  /** "Vrull sot". */
  label: string
  /** Ndarësi i dhjetëshes ("," shqip, "." anglisht), për litrat që shkruan telefoni. */
  decimal: string
  /** Sa shton butoni i ujit. */
  waterMl: number
  /** "+250 ml", "+250" për widget-in e ngushtë, dhe emri për lexuesin e ekranit. */
  waterLabel: string
  waterShort: string
  waterSpoken: string
  /** Pjesët njëra pas tjetrës; pas të fundit vlen `stale`. */
  frames: WidgetFrame[]
  /** App-i nuk është hapur prej më shumë se një dite: pa numra, vetëm "Hap". */
  stale: { title: string; actionLabel: string }
}

/** Gjendja e Sot që i duhet widget-it (nga `todayView`, data/today.ts). */
export type WidgetMode = 'train' | 'session' | 'rest' | 'done' | 'skipped' | 'paused' | 'completed' | 'none'

export interface FrameInput {
  from: number
  until: number
  mode: WidgetMode
  /** Dita e kthimit nga pauza (V233), YYYY-MM-DD; null pa datë ose jashtë pauzës. */
  returnsOn?: string | null
  /** Emri i ditës së programit ("Gjoks, triceps, pulpa") dhe numri i saj, për stërvitjen e radhës. */
  dayName: string | null
  /** `programs.template` i programit: emri përkthehet vetëm kur vjen nga një shabllon. */
  template: string | null
  dayNumber: number | null
  /** "17:15": ora e stërvitjes së sotme. */
  trainingTime: string
  /** Setet e ruajtura dhe gjithsej, te seanca e hapur. */
  loggedSets: number
  sets: number
  protein: { eatenG: number; targetG: number | null }
  water: { date: string; from: number; until: number; totalMl: number; targetMl: number | null }
}

/** Litrat si te matësi i Sot: "1,5", "1,75", "3,0". */
export const litres = ({ fmt }: Pick<I18n, 'fmt'>, ml: number) => fmt.number(ml / 1000, { minDigits: 1, maxDigits: 2 })

function dayTitle({ t }: I18n, input: FrameInput): string {
  const name = programDayName(t, input.dayName, input.template)
  return name || (input.dayNumber === null ? '' : t('today.workoutTitle', { day: input.dayNumber }))
}

function title(i18n: I18n, input: FrameInput): string {
  const { t, fmt } = i18n
  switch (input.mode) {
    case 'train':
      return t('widget.train', { day: dayTitle(i18n, input), time: input.trainingTime })
    case 'session':
      // Stërvitja e lirë ende pa ushtrime (V231): vetëm emri.
      if (input.sets === 0) return dayTitle(i18n, input)
      return t('widget.session', { day: dayTitle(i18n, input), done: input.loggedSets, count: input.sets })
    case 'rest':
      return t('widget.rest')
    case 'done':
      return t('widget.done')
    case 'skipped':
      return t('widget.skipped')
    case 'paused':
      return input.returnsOn ? t('pause.widget.until', { date: fmt.date(new Date(`${input.returnsOn}T12:00:00`), { weekday: false }) }) : t('pause.widget.open')
    case 'completed':
      return t('widget.completed')
    case 'none':
      return t('widget.none')
  }
}

function action(mode: WidgetMode): WidgetAction {
  return mode === 'train' ? 'start' : mode === 'session' ? 'resume' : 'open'
}

function waterTexts(i18n: I18n, water: FrameInput['water']): Pick<WidgetWater, 'text' | 'template' | 'goal'> {
  const { t, fmt } = i18n
  const target = water.targetMl === null ? null : fmt.unit(water.targetMl / 1000, 'L', { minDigits: 1, maxDigits: 2 })
  const line = (total: string) => (target === null ? t('widget.water.noTarget', { total }) : t('widget.water', { total, target }))
  return { text: line(litres(i18n, water.totalMl)), template: line('{total}'), goal: target === null ? null : t('widget.goal', { target }) }
}

function proteinDay({ t, fmt }: I18n, { eatenG, targetG }: FrameInput['protein']): WidgetProtein {
  const label = t('food.protein')
  if (targetG === null) {
    const value = fmt.unit(Math.round(eatenG), 'g')
    return { label, text: `${label} ${value}`, value, goal: null }
  }
  const value = fmt.number(Math.round(eatenG))
  const goal = t('widget.goal', { target: fmt.unit(Math.round(targetG), 'g') })
  return { label, text: `${label} ${value} ${goal}`, value, goal }
}

export const ACTION_LABEL = { start: 'widget.action.start', resume: 'widget.action.resume', open: 'widget.action.open' } as const

/** Një pjesë e widget-it nga gjendja e Sot në fillimin e saj. */
export function widgetFrame(i18n: I18n, input: FrameInput): WidgetFrame {
  const { t, fmt } = i18n
  const target = input.protein.targetG
  const left = target === null ? null : Math.round(target - input.protein.eatenG)
  const next = action(input.mode)
  return {
    from: input.from,
    until: input.until,
    title: title(i18n, input),
    protein: left === null ? null : left > 0 ? t('widget.protein.left', { amount: fmt.unit(left, 'g') }) : t('widget.protein.done'),
    proteinDay: proteinDay(i18n, input.protein),
    water: { date: input.water.date, from: input.water.from, until: input.water.until, totalMl: input.water.totalMl, ...waterTexts(i18n, input.water) },
    action: next,
    actionLabel: t(ACTION_LABEL[next]),
  }
}

/** Pamja pa pjesë: tekstet e përbashkëta dhe gjendja pas pjesës së fundit. */
function base(i18n: I18n, frames: WidgetFrame[]): WidgetSnapshot {
  const { t, fmt } = i18n
  return {
    version: 1,
    label: t('widget.title'),
    decimal: fmt.number(1.5, { minDigits: 1, maxDigits: 1 }).replace(/\d/g, '') || '.',
    waterMl: GLASS_ML,
    waterLabel: t('widget.water.add', { ml: GLASS_ML }),
    waterShort: t('widget.water.addShort', { ml: GLASS_ML }),
    waterSpoken: t('widget.water.spoken', { ml: GLASS_ML }),
    frames,
    stale: { title: t('widget.stale'), actionLabel: t('widget.action.open') },
  }
}

export function widgetSnapshotOf(i18n: I18n, inputs: FrameInput[]): WidgetSnapshot {
  return base(i18n, inputs.map((input) => widgetFrame(i18n, input)))
}

/**
 * Para hapave të parë (ose pa hyrje): "Hape Vrullin për të nisur" dhe "Hap", pa proteinë dhe pa ujë, gjithnjë
 * (një pjesë pa fund).
 */
export function setupSnapshot(i18n: I18n, now: number): WidgetSnapshot {
  const { t } = i18n
  const frame: WidgetFrame = {
    from: now,
    until: Number.MAX_SAFE_INTEGER,
    title: t('widget.setup'),
    protein: null,
    proteinDay: null,
    water: null,
    action: 'open',
    actionLabel: t('widget.action.open'),
  }
  return base(i18n, [frame])
}

/** Sa pjesë mbulon pamja (rreth një ditë e gjysmë: deri në fund të ditës së ushqimit të nesërme). */
export const MAX_FRAMES = 4

/**
 * Kufijtë e pjesëve: `now`, pastaj mesnatat (stërvitja) dhe fundet e ditëve të ushqimit pas tij, të renditura dhe pa
 * përsëritje, deri te `horizon` (fundi i ditës së ushqimit të nesërme). Pjesa i-të është [kufiri i, kufiri i + 1).
 */
export function framePoints(now: Date, foodDayEnds: readonly number[], horizon: number): number[] {
  const start = now.getTime()
  const points = new Set<number>([horizon])
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
  while (midnight.getTime() < horizon) {
    points.add(midnight.getTime())
    midnight.setDate(midnight.getDate() + 1)
  }
  for (const end of foodDayEnds) if (end > start && end < horizon) points.add(end)
  return [start, ...[...points].filter((point) => point > start).sort((a, b) => a - b)].slice(0, MAX_FRAMES + 1)
}

/**
 * Pjesa që vlen në çastin `at`, si e zgjedh telefoni: e para që nuk ka mbaruar (para fillimit të së parës, ora e
 * telefonit mbetet te e para); null pas të fundit.
 */
export function frameAt(snapshot: WidgetSnapshot, at: number): WidgetFrame | null {
  return snapshot.frames.find((frame) => at < frame.until) ?? null
}
