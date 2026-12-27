import type { MealKey } from '@/nutrition/meals'

// Ritmi i ditës te Sot (V57, SPEC §0.3f), pa UI dhe pa bazë: pozicionet e pikave nga zgjimi te gjumi (vaktet e
// orarit, stërvitja dhe "Tani"), vakti i radhës, pika më e afërt me gishtin dhe lëvizja e një vakti që vjen
// (V35). Orët janë minuta nga mesnata e ditës së ushqimit (V46): pas mesnate kalojnë 1440, si te `mealSchedule`.

/** Një vakt i orarit të ditës, me çfarë ka ngrënë përdoruesi në të (kcal dhe proteina të regjistruara). */
export interface RhythmMeal {
  meal: MealKey
  time: string
  minutes: number
  eaten: boolean
  /** I kapërcyer (V71): pika del e mbyllur, si një vakt i ngrënë. */
  skipped?: boolean
  kcal: number
  proteinG: number
}

export interface RhythmInput {
  wakeTime: string
  sleepTime: string
  meals: readonly RhythmMeal[]
  /** Stërvitja e sotme: ora e fillimit dhe nëse u bë; null kur sot s'ka stërvitje. */
  workout: { time: string; done: boolean } | null
  /** Stërvitjet e lira të mbyllura (V260g): një pikë e bërë për secilën. */
  /** `minutes` vjen nga dita e ushqimit: një vrapim para zgjimit s'është pas mesnate. */
  free?: readonly { sessionId: string; time: string; minutes: number }[]
  /** Çasti i tanishëm, në minuta nga mesnata e ditës së ushqimit. */
  nowMinutes: number
}

export interface RhythmPoint {
  /** Çelësi i vaktit, "workout" (programi) ose "free:<seanca>". */
  id: MealKey | 'workout' | `free:${string}`
  /** Seanca e një stërvitjeje të lirë. */
  sessionId?: string
  kind: 'meal' | 'workout'
  minutes: number
  time: string
  /** Pozicioni mbi vijë: 0 te zgjimi, 1 te gjumi. */
  fraction: number
  /** Vakti i ngrënë, ose stërvitja e bërë. */
  done: boolean
  /** Ora e pikës ka kaluar. */
  past: boolean
  kcal: number
  proteinG: number
}

export interface Rhythm {
  wakeTime: string
  sleepTime: string
  startMinutes: number
  endMinutes: number
  nowMinutes: number
  /** "Tani" mbi vijë, brenda 0–1 (para zgjimit 0, pas gjumit 1). */
  nowFraction: number
  nowTime: string
  points: RhythmPoint[]
  /** Vakti i radhës: i pari pa regjistrim që nuk ka kaluar më shumë se 1 orë. */
  next: RhythmPoint | null
  /** Minutat deri te vakti i radhës (0 kur ora e tij ka kaluar tashmë). */
  nextInMinutes: number | null
  eatenMeals: number
  totalMeals: number
}

/** Një vakt pa regjistrim vazhdon të jetë "i radhës" deri 1 orë pas orës së tij (si te Ushqimi). */
export const MEAL_GRACE_MINUTES = 60
/** Hendeku më i vogël mes dy pikave kur lëviz një vakt. */
export const MIN_GAP_MINUTES = 10
const SNAP_MINUTES = 5
/** Vaktet që ndjekin stërvitjen ose gjumin dhe nuk lëvizen me dorë në ritëm. */
const ANCHORED: readonly MealKey[] = ['pre_workout', 'post_workout', 'bedtime']

const toMinutes = (time: string) => {
  const [hours, minutes] = time.split(':').map(Number)
  return hours * 60 + minutes
}

/** Ora e ditës "HH:MM" nga minutat, edhe mbi 24 orë. */
export function clockText(minutes: number): string {
  const value = ((Math.round(minutes) % 1440) + 1440) % 1440
  return `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`
}

/** Orët dhe minutat e plota të një kohe "pas": 90 → 1 orë, 30 min. */
export function untilParts(minutes: number): { hours: number; minutes: number } {
  const total = Math.max(0, Math.round(minutes))
  return { hours: Math.floor(total / 60), minutes: total % 60 }
}

export function rhythmOf(input: RhythmInput): Rhythm {
  const startMinutes = toMinutes(input.wakeTime)
  let endMinutes = toMinutes(input.sleepTime)
  if (endMinutes <= startMinutes) endMinutes += 1440
  const span = endMinutes - startMinutes
  const fractionOf = (minutes: number) => Math.min(1, Math.max(0, (minutes - startMinutes) / span))
  const { nowMinutes } = input

  const meals = input.meals.map(
    (meal): RhythmPoint => ({
      id: meal.meal,
      kind: 'meal',
      minutes: meal.minutes,
      time: meal.time,
      fraction: fractionOf(meal.minutes),
      done: meal.eaten || meal.skipped === true,
      past: meal.minutes < nowMinutes,
      kcal: meal.kcal,
      proteinG: meal.proteinG,
    }),
  )
  const points = [...meals]
  const addWorkout = (id: RhythmPoint['id'], time: string, minutes: number, done: boolean, sessionId?: string) => {
    points.push({ id, kind: 'workout', minutes, time, fraction: fractionOf(minutes), done, past: minutes < nowMinutes, kcal: 0, proteinG: 0, ...(sessionId ? { sessionId } : {}) })
  }
  if (input.workout) {
    // Ora e planit: më herët se 1 orë para zgjimit do të thotë pas mesnate.
    let minutes = toMinutes(input.workout.time)
    if (minutes < startMinutes - 60) minutes += 1440
    addWorkout('workout', input.workout.time, minutes, input.workout.done)
  }
  for (const free of input.free ?? []) addWorkout(`free:${free.sessionId}`, free.time, free.minutes, true, free.sessionId)
  points.sort((a, b) => a.minutes - b.minutes)

  const next = meals.find((point) => !point.done && point.minutes >= nowMinutes - MEAL_GRACE_MINUTES) ?? null
  return {
    wakeTime: input.wakeTime,
    sleepTime: input.sleepTime,
    startMinutes,
    endMinutes,
    nowMinutes,
    nowFraction: fractionOf(nowMinutes),
    nowTime: clockText(nowMinutes),
    points,
    next,
    nextInMinutes: next ? Math.max(0, next.minutes - nowMinutes) : null,
    eatenMeals: meals.filter((point) => point.done).length,
    totalMeals: meals.length,
  }
}

/**
 * Ikonat e stërvitjes më afër se `gap` (pjesë e vijës) largohen nga njëra-tjetra rreth mesit të tyre, që asnjëra të mos
 * mbulojë tjetrën dhe secila të preket. Ndryshon vetëm vendi mbi vijë, jo ora.
 */
export function spreadWorkouts(points: readonly RhythmPoint[], gap: number): RhythmPoint[] {
  interface Cluster {
    items: RhythmPoint[]
    sum: number
    start: number
  }
  const startOf = ({ items, sum }: Omit<Cluster, 'start'>) => {
    const width = (items.length - 1) * gap
    return Math.max(0, Math.min(1 - width, sum / items.length - width / 2))
  }
  const clusters: Cluster[] = []
  for (const point of points.filter((item) => item.kind === 'workout').sort((a, b) => a.fraction - b.fraction)) {
    let cluster = { items: [point], sum: point.fraction, start: point.fraction }
    for (let last = clusters.at(-1); last && cluster.start < last.start + last.items.length * gap - 1e-9; last = clusters.at(-1)) {
      clusters.pop()
      const merged = { items: [...last.items, ...cluster.items], sum: last.sum + cluster.sum }
      cluster = { ...merged, start: startOf(merged) }
    }
    clusters.push(cluster)
  }
  const places = new Map(clusters.flatMap(({ items, start }) => items.map((item, index) => [item.id, start + index * gap] as const)))
  return points.map((point) => {
    const fraction = places.get(point.id)
    return fraction === undefined || fraction === point.fraction ? point : { ...point, fraction }
  })
}

/** Pika më e afërt me një pozicion mbi vijë (0–1); në mes të dyve, e para. */
export function nearestPoint(points: readonly RhythmPoint[], fraction: number): RhythmPoint | null {
  let best: RhythmPoint | null = null
  for (const point of points) {
    if (best === null || Math.abs(point.fraction - fraction) < Math.abs(best.fraction - fraction) - 1e-9) best = point
  }
  return best
}

/** Një vakt që vjen lëviz me dorë: jo i ngrënë, jo stërvitja, jo vaktet para dhe pas saj, jo vakti para gjumit. */
export function canMoveMeal(point: RhythmPoint, nowMinutes: number): boolean {
  return point.kind === 'meal' && !point.done && !ANCHORED.includes(point.id as MealKey) && point.minutes >= nowMinutes - MEAL_GRACE_MINUTES
}

export interface MealMove {
  meal: MealKey
  /** Ora e re e vaktit që lëviz, në minuta (e rrumbullakuar në 5 minuta, brenda kufijve). */
  minutes: number
  /** Sa minuta lëvizi vakti (i njëjti numër për vaktet që vijnë pas tij). */
  delta: number
  /** Vaktet pas tij që lëvizin bashkë me të. */
  shifts: { meal: MealKey; from: number; to: number }[]
  /** Ora e kërkuar ra jashtë kufijve (e kaluara, vaktet fqinje) dhe u përshtat. */
  clamped: boolean
}

/**
 * Lëvizja e një vakti që vjen te `wanted` (minuta): vaktet e zakonshme pas tij që s'janë ngrënë lëvizin bashkë me
 * të me të njëjtën diferencë; vaktet para dhe pas stërvitjes, ai para gjumit dhe të ngrënat mbeten, dhe asnjë vakt
 * nuk i afrohet një pike të fiksuar më pak se `MIN_GAP_MINUTES`. Nuk futet në të kaluarën. Null kur vakti nuk lëviz.
 */
export function moveMeals(points: readonly RhythmPoint[], meal: MealKey, wanted: number, nowMinutes: number): MealMove | null {
  const ordered = [...points].sort((a, b) => a.minutes - b.minutes)
  const index = ordered.findIndex((point) => point.id === meal)
  const dragged = ordered[index]
  if (!dragged || !canMoveMeal(dragged, nowMinutes)) return null

  const group = ordered.filter((point, at) => at >= index && point.kind === 'meal' && (at === index || (!point.done && !ANCHORED.includes(point.id as MealKey))))
  const inGroup = new Set(group)
  const before = ordered[index - 1]
  // Poshtë: jo para "Tani", jo para pikës para tij me hendek.
  const low = Math.max(nowMinutes, before ? before.minutes + MIN_GAP_MINUTES : -Infinity) - dragged.minutes
  // Lart: çdo anëtar i grupit mban hendek para pikës së parë të fiksuar pas tij.
  let high = Infinity
  for (const member of group) {
    const fixed = ordered.find((point) => point.minutes > member.minutes && !inGroup.has(point))
    if (fixed) high = Math.min(high, fixed.minutes - MIN_GAP_MINUTES - member.minutes)
  }
  if (low > high) return null

  const target = Math.round(wanted / SNAP_MINUTES) * SNAP_MINUTES
  const wantedDelta = target - dragged.minutes
  const delta = Math.min(high, Math.max(low, wantedDelta))
  return {
    meal,
    minutes: dragged.minutes + delta,
    delta,
    shifts: group.slice(1).map((member) => ({ meal: member.id as MealKey, from: member.minutes, to: member.minutes + delta })),
    clamped: delta !== wantedDelta,
  }
}

/** Gjysma e rrethit të stërvitjes (22 px) dhe hapësirat rreth etiketës së orës, në px. */
const WORKOUT_HALF = 11
const WORKOUT_GAP = 3
const SLEEP_GAP = 6

/**
 * Vendi i orës së tanishme mbi vijë (V225e), nga gjerësitë e vërteta të etiketave: `now` dhe `workout` (një ose disa ikona)
 * janë qendrat në px nga majtas, `inset` anash vijës. Pranë një ikone stërvitjeje ora shmanget te vendi i lirë më i afërt;
 * kur nuk ka vend pa prekur "Gjumi", "Gjumi" fshihet.
 */
export function nowLabelPlace({ width, inset, now, workout, nowWidth, sleepWidth }: { width: number; inset: number; now: number; workout: number | readonly number[] | null; nowWidth: number; sleepWidth: number }): { center: number; hideSleep: boolean } {
  const half = nowWidth / 2
  const inside = (center: number) => Math.min(Math.max(center, half), width - half)
  const meetsSleep = (center: number) => center + half + SLEEP_GAP > width - inset - sleepWidth
  const reach = half + WORKOUT_HALF + WORKOUT_GAP
  const icons = workout === null ? [] : [workout].flat()
  const free = (center: number) => icons.every((icon) => Math.abs(center - icon) >= reach - 1e-9)
  let center = inside(now)
  if (!free(center)) {
    const fits = icons
      .flatMap((icon) => [icon - reach, icon + reach])
      .filter((side) => inside(side) === side && free(side))
      .sort((a, b) => Math.abs(a - now) - Math.abs(b - now))
    center = fits.find((side) => !meetsSleep(side)) ?? fits[0] ?? center
  }
  return { center, hideSleep: meetsSleep(center) }
}
