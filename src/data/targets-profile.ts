import { type Activity, adjustedTargets, calculateTargets, type Goal, type Sex, type TargetsResult, withAdjustment } from '@/nutrition/calculator'
import { type GoalWeight, goalWeightFits, parseGoalWeight } from '@/nutrition/goal-weight'
import { type DayType, JIM_TOTALS, type Macros, nutritionTargets } from '@/nutrition/targets'
import { numberOrNull } from '@/lib/number'
import { settingsRow } from './settings-row'
import type { LocalStore } from './store'
import type { LocalRow } from './tables'

// Objektivat personale (V32, V2-E2-03): të dhënat e kalkulatorit te `user_settings`. Pa gjininë,
// gjatësinë, aktivitetin dhe qëllimin mbeten objektivat e Jimit (Q15). Objektivat personale vlejnë
// nga `targets_from`; objektivat e ruajtura të një date (`nutrition_targets`) nuk ndryshojnë më pas,
// përveç atyre të sotme dhe të ardhshme, që rillogariten kur ruhet profili. Korrigjimet e pranuara
// të kontrollit javor (V33, `weekly_checks`) u shtohen të dyja llojeve të ditës, te karbohidratet.

export interface TargetsProfile {
  sex: Sex | null
  birthYear: number | null
  heightCm: number | null
  activity: Activity | null
  goal: Goal | null
  /** Madhësia e ritmit (% e peshës në javë); null = parazgjedhja e qëllimit. */
  ratePct: number | null
  proteinGPerKg: number | null
  fatGPerKg: number | null
  bodyFatPct: number | null
  /** Yndyra u vendos pasi formula e shiritit u ndreq (V239); false = vlerë e vjetër, që duhet rimatur. */
  bodyFatChecked: boolean
  /** Mirëmbajtja e njohur e një dite pushimi. */
  maintenanceKcal: number | null
  /** Pesha e synuar (V189), siç është ruajtur; a vlen ende e thotë `goalWeightView`. */
  goalWeight: GoalWeight | null
  /** Data nga e cila vlejnë objektivat personale; null = ende objektivat e Jimit. */
  from: string | null
  /** Korrigjimet e pranuara të kontrollit javor, sipas datës. */
  adjustments: readonly TargetAdjustment[]
  /**
   * Zgjedhja e burimit (V62): 'jim' = totalet e planit të Jimit, pa shkallëzim; null = si më parë
   * (objektivat personale kur ka profil nga `from`, përndryshe të Jimit të shkallëzuara sipas peshës).
   * Të dhënat personale mbeten të ruajtura.
   */
  choice: TargetsChoice | null
  /** Objektivat e mëparshëm sipas datës (V252), nga më i vjetri; mungon kur s'ka pasur ndryshim. */
  past?: readonly PastTargets[]
}

/** Profili që vlente për datat para `until`, me seancat në javë të asaj kohe. */
export interface PastTargets {
  until: string
  sessionsPerWeek: number
  /** Ditët e stërvitjes së atëhershme, për llojin e ditës. */
  trainingDays?: number[]
  profile: Omit<TargetsProfile, 'adjustments' | 'past' | 'goalWeight' | 'bodyFatChecked'>
}

export type TargetsChoice = 'jim'

/** Një korrigjim i pranuar (V33): kcal në ditë nga data, te karbohidratet. */
export interface TargetAdjustment {
  weekStart: string
  from: string
  kcal: number
}

export type TargetsInput = Omit<TargetsProfile, 'from' | 'adjustments' | 'choice' | 'past'>

/** Kufijtë e vitit të lindjes që pranon llogaritja: nga 100 deri në 14 vjeç. */
export const birthYearRange = (year: number) => ({ min: year - 100, max: year - 14 })

/** Teksti i fushës së vitit: bosh = pa vit; i paplotë ose jashtë kufijve = gabim (V224b). */
export function parseBirthYear(text: string, year: number): { value: number | null; invalid: boolean } {
  if (text === '') return { value: null, invalid: false }
  const parsed = Number(text)
  const { min, max } = birthYearRange(year)
  const valid = text.length === 4 && parsed >= min && parsed <= max
  return { value: valid ? parsed : null, invalid: !valid }
}

export const EMPTY_TARGETS_PROFILE: TargetsProfile = {
  sex: null,
  birthYear: null,
  heightCm: null,
  activity: null,
  goal: null,
  ratePct: null,
  proteinGPerKg: null,
  fatGPerKg: null,
  bodyFatPct: null,
  bodyFatChecked: false,
  maintenanceKcal: null,
  goalWeight: null,
  from: null,
  adjustments: [],
  choice: null,
}

const SEXES: readonly Sex[] = ['male', 'female']
const ACTIVITIES: readonly Activity[] = ['sedentary', 'light', 'standing', 'physical']
const GOALS: readonly Goal[] = ['gain', 'maintain', 'lose']
const oneOf = <T extends string>(values: readonly T[], value: unknown): T | null => (values.includes(value as T) ? (value as T) : null)

/** Profili ka të dhënat që i duhen kalkulatorit. */
export function isComplete(profile: TargetsInput): profile is TargetsInput & { sex: Sex; heightCm: number; activity: Activity; goal: Goal } {
  return profile.sex !== null && profile.heightCm !== null && profile.activity !== null && profile.goal !== null
}

/** Korrigjimet e pranuara, të renditura sipas datës; një javë me dy vendime merr të fundit. */
export async function readAdjustments(store: LocalStore): Promise<TargetAdjustment[]> {
  const latest = new Map<string, LocalRow>()
  for (const row of await store.all('weekly_checks')) {
    const week = String(row.week_start).slice(0, 10)
    const current = latest.get(week)
    if (!current || String(row.updated_at ?? '') > String(current.updated_at ?? '')) latest.set(week, row)
  }
  return [...latest.values()]
    .filter((row) => row.status === 'accepted' && Number(row.kcal) !== 0)
    .map((row) => ({ weekStart: String(row.week_start).slice(0, 10), from: String(row.applies_from).slice(0, 10), kcal: Number(row.kcal) }))
    .sort((a, b) => a.from.localeCompare(b.from))
}

/** Shuma e korrigjimeve që vlejnë në një datë; dyshemeja e pret kur zbatohet, jo këtu, që një ritëm tjetër të mos i ndryshojë. */
const adjustmentOn = (adjustments: readonly Pick<TargetAdjustment, 'from' | 'kcal'>[], date: string) =>
  adjustments.filter((adjustment) => adjustment.from <= date).reduce((sum, adjustment) => sum + adjustment.kcal, 0)

/** Objektivat e kalkulatorit me korrigjimet e pranuara deri në një datë. */
export const correctedTargets = (result: TargetsResult, adjustments: readonly Pick<TargetAdjustment, 'from' | 'kcal'>[], date: string) =>
  adjustedTargets(result, adjustmentOn(adjustments, date))

// Zgjedhja jeton te `user_settings.reminders` (jsonb, çelësi `targets_source`), si cilësimet e tjera
// pa kolonë: sinkronizohet pa migrim dhe ruajtja e rikujtuesve e ruan (`reminders.ts`).
const CHOICE_KEY = 'targets_source'
// Pesha e synuar (V189c), po aty: shkruhet vetëm te `saveTargetsProfile`, bashkë me qëllimin dhe ritmin.
const GOAL_WEIGHT_KEY = 'goal_weight'

// Deri te ndreqja e formulës (V239) numri me shirit dilte më i lartë dhe perimetrat e tij s'ruheshin, ndaj s'rillogaritet:
// shenja thotë që vlera e ruajtur është vendosur pas saj.
const BODY_FAT_KEY = 'body_fat_checked'

const bodyFatCheckedOf = (row: Record<string, unknown>): boolean => {
  const raw = row.reminders
  return !!raw && typeof raw === 'object' && (raw as Record<string, unknown>)[BODY_FAT_KEY] === true
}

// Historiku (V252): një çelës për datë ndryshimi te i njëjti jsonb, që dy telefona të mos e mbishkruajnë njëri-tjetrin.
// Kolonat mbajnë gjithmonë profilin e sotëm; versioni i mëparshëm i app-it i lexon ato dhe nuk i prek këta çelësa.
export const PAST_TARGETS_PREFIX = 'targets_before:'

/** Fushat e profilit që ndryshojnë objektivat. */
const TARGET_FIELDS = ['sex', 'birthYear', 'heightCm', 'activity', 'goal', 'ratePct', 'proteinGPerKg', 'fatGPerKg', 'bodyFatPct', 'maintenanceKcal', 'choice'] as const

const pastTargetsOf = (row: Record<string, unknown>): PastTargets[] =>
  Object.entries((row.reminders ?? {}) as Record<string, unknown>)
    .flatMap(([key, value]) => {
      if (!key.startsWith(PAST_TARGETS_PREFIX) || !value || typeof value !== 'object') return []
      const raw = value as Record<string, unknown>
      return [
        {
          until: key.slice(PAST_TARGETS_PREFIX.length),
          sessionsPerWeek: numberOrNull(raw.sessions) ?? 4,
          ...(Array.isArray(raw.days) ? { trainingDays: raw.days.map(Number) } : {}),
          profile: {
            sex: oneOf(SEXES, raw.sex),
            birthYear: numberOrNull(raw.birthYear),
            heightCm: numberOrNull(raw.heightCm),
            activity: oneOf(ACTIVITIES, raw.activity),
            goal: oneOf(GOALS, raw.goal),
            ratePct: numberOrNull(raw.ratePct),
            proteinGPerKg: numberOrNull(raw.proteinGPerKg),
            fatGPerKg: numberOrNull(raw.fatGPerKg),
            bodyFatPct: numberOrNull(raw.bodyFatPct),
            maintenanceKcal: numberOrNull(raw.maintenanceKcal),
            from: typeof raw.from === 'string' ? raw.from : null,
            choice: raw.choice === 'jim' ? ('jim' as const) : null,
          },
        },
      ]
    })
    .sort((a, b) => a.until.localeCompare(b.until))

/**
 * Para se profili të ndryshojë: ditët para `today` mbajnë atë që vlente deri tani. Ndryshimi i parë i ditës ruan;
 * të tjerët e asaj dite nuk e prekin. Pa asnjë zgjedhje të mëparshme ditët e kaluara janë tashmë të Jimit sipas peshës.
 */
async function keepPastTargets(store: LocalStore, current: TargetsProfile, next: Partial<TargetsProfile>, today: string) {
  const row = await settingsRow(store)
  if (!row) return
  const changed = TARGET_FIELDS.some((field) => (field in next ? next[field] !== current[field] : false))
  if (!changed || (current.from === null && current.choice === null && next.choice !== 'jim')) return
  await keepSnapshot(store, row, current, today)
}

/** E njëjta për ditët e stërvitjes (V252): vlen edhe pa objektiva personale, se lloji i ditës i ndryshon. */
export async function keepPastTrainingDays(store: LocalStore, nextDays: readonly number[], today: string) {
  const row = await settingsRow(store)
  if (!row || !Array.isArray(row.training_days)) return
  const same = (days: readonly unknown[]) => days.map(Number).sort().join()
  if (same(row.training_days) === same(nextDays)) return
  await keepSnapshot(store, row, await readTargetsProfile(store), today)
}

async function keepSnapshot(store: LocalStore, row: LocalRow, current: TargetsProfile, today: string) {
  if (current.past?.some((entry) => entry.until === today)) return
  await store.patchKeys('user_settings', row.id, 'reminders', { [`${PAST_TARGETS_PREFIX}${today}`]: snapshotOf(row, current) })
}

function snapshotOf(row: Record<string, unknown>, current: TargetsProfile) {
  const kept = Object.fromEntries([...TARGET_FIELDS, 'from' as const].map((field) => [field, current[field]]))
  const days = Array.isArray(row.training_days) ? row.training_days : undefined
  return { ...kept, sessions: days?.length ?? 4, days }
}

/**
 * Profili i një rreshti cilësimesh si objektiva të kaluar për ditët para `until` (rikthimi te një llogari tjetër, V262f);
 * null kur ai rresht s'ka zgjedhur asgjë.
 */
export function pastTargetsEntry(row: Record<string, unknown>, until: string): [string, unknown] | null {
  const profile = profileOf(row)
  return profile.from === null && profile.choice === null ? null : [`${PAST_TARGETS_PREFIX}${until}`, snapshotOf(row, profile)]
}

const choiceOf = (row: Record<string, unknown> | undefined): TargetsChoice | null => {
  const raw = row?.reminders
  return raw && typeof raw === 'object' && (raw as Record<string, unknown>)[CHOICE_KEY] === 'jim' ? 'jim' : null
}

const goalWeightOf = (row: Record<string, unknown>): GoalWeight | null => {
  const raw = row.reminders
  return raw && typeof raw === 'object' ? parseGoalWeight((raw as Record<string, unknown>)[GOAL_WEIGHT_KEY]) : null
}

/**
 * Zgjedh burimin e objektivave (V62). 'personal' heq zgjedhjen e Jimit dhe rikthen objektivat
 * personale kur profili është i plotë; ato të ruajtura nga sot rillogariten, të kaluarat mbeten.
 */
export async function setTargetsChoice(store: LocalStore, choice: 'jim' | 'personal', today: string) {
  const row = await settingsRow(store)
  if (!row) return
  await keepPastTargets(store, await readTargetsProfile(store), { choice: choice === 'jim' ? 'jim' : null }, today)
  await store.patchKeys('user_settings', row.id, 'reminders', { [CHOICE_KEY]: choice === 'jim' ? 'jim' : undefined })
  await refreshSavedTargets(store, await readTargetsProfile(store), today)
}

export async function readTargetsProfile(store: LocalStore): Promise<TargetsProfile> {
  const [row, adjustments] = await Promise.all([settingsRow(store), readAdjustments(store)])
  return row ? { ...profileOf(row), adjustments } : { ...EMPTY_TARGETS_PROFILE, adjustments }
}

function profileOf(row: Record<string, unknown>): TargetsProfile {
  const past = pastTargetsOf(row)
  return {
    ...(past.length > 0 ? { past } : {}),
    choice: choiceOf(row),
    sex: oneOf(SEXES, row.sex),
    birthYear: numberOrNull(row.birth_year),
    heightCm: numberOrNull(row.height_cm),
    activity: oneOf(ACTIVITIES, row.activity),
    goal: oneOf(GOALS, row.goal),
    ratePct: numberOrNull(row.rate_pct),
    proteinGPerKg: numberOrNull(row.protein_g_per_kg),
    fatGPerKg: numberOrNull(row.fat_g_per_kg),
    bodyFatPct: numberOrNull(row.body_fat_pct),
    bodyFatChecked: bodyFatCheckedOf(row),
    maintenanceKcal: numberOrNull(row.maintenance_kcal),
    goalWeight: goalWeightOf(row),
    from: typeof row.targets_from === 'string' ? row.targets_from.slice(0, 10) : null,
    adjustments: [],
  }
}

/** Objektivat e kalkulatorit për një profil të plotë, ose null. */
export function personalTargets(profile: TargetsInput, input: { weightKg: number; sessionsPerWeek: number; date: string }): TargetsResult | null {
  if (!isComplete(profile)) return null
  return calculateTargets({
    sex: profile.sex,
    birthYear: profile.birthYear,
    heightCm: profile.heightCm,
    weightKg: input.weightKg,
    activity: profile.activity,
    sessionsPerWeek: input.sessionsPerWeek,
    goal: profile.goal,
    ratePctPerWeek: profile.ratePct,
    bodyFatPct: profile.bodyFatPct,
    knownMaintenanceKcal: profile.maintenanceKcal,
    proteinGPerKg: profile.proteinGPerKg,
    fatGPerKg: profile.fatGPerKg,
    today: input.date,
  })
}

export type TargetsSource = 'jim' | 'personal'

/** Objektivat e një date: personale nga `from` me një profil të plotë, përndryshe të Jimit. */
export function targetsFor(
  profile: TargetsProfile,
  input: { weightKg: number; dayType: DayType; date: string; sessionsPerWeek: number },
): { macros: Macros; source: TargetsSource } {
  const then = profile.past?.find((entry) => input.date < entry.until)
  if (then) return targetsFor({ ...then.profile, bodyFatChecked: true, goalWeight: null, adjustments: profile.adjustments }, { ...input, sessionsPerWeek: then.sessionsPerWeek })
  // "Plani i Jimit" (V62): totalet e PDF-së (faqja 13), pa peshë dhe pa shkallëzim.
  if (profile.choice === 'jim') return { macros: { ...JIM_TOTALS[input.dayType] }, source: 'jim' }
  const personal = profile.from !== null && input.date >= profile.from ? personalTargets(profile, input) : null
  if (personal) return { macros: withAdjustment(personal[input.dayType], adjustmentOn(profile.adjustments, input.date), personal.floorKcal), source: 'personal' }
  return { macros: nutritionTargets(input.weightKg, input.dayType), source: 'jim' }
}

/**
 * Ruan profilin te `user_settings`. Data e fillimit mbetet ajo e ruajtjes së parë, që ditët mes dy
 * ruajtjeve të mos kthehen te Jimi; objektivat e ruajtura nga sot e tutje rillogariten me të njëjtin
 * lloj dite dhe të njëjtën peshë, ato të kaluara mbeten.
 */
export async function saveTargetsProfile(store: LocalStore, input: TargetsInput, today: string) {
  const row = await settingsRow(store)
  if (!row) return
  const current = await readTargetsProfile(store)
  const from = current.from ?? today
  await keepPastTargets(store, current, { ...input, choice: null }, today)
  await store.put('user_settings', {
    id: row.id,
    sex: input.sex,
    birth_year: input.birthYear,
    height_cm: input.heightCm,
    activity: input.activity,
    goal: input.goal,
    rate_pct: input.ratePct,
    protein_g_per_kg: input.proteinGPerKg,
    fat_g_per_kg: input.fatGPerKg,
    body_fat_pct: input.bodyFatPct,
    maintenance_kcal: input.maintenanceKcal,
    targets_from: from,
  })
  // Ruajtja e të dhënave personale është zgjedhja e "Të miat" (V62). Një peshë e synuar që bie ndesh me
  // qëllimin, ose me mirëmbajtje, nuk ruhet.
  await store.patchKeys('user_settings', row.id, 'reminders', {
    [CHOICE_KEY]: undefined,
    [GOAL_WEIGHT_KEY]: goalWeightFits(input.goal, input.goalWeight) ? input.goalWeight : undefined,
    [BODY_FAT_KEY]: input.bodyFatPct !== null && input.bodyFatChecked ? true : undefined,
  })
  await refreshSavedTargets(store, { ...input, from, adjustments: current.adjustments, choice: null }, today)
}

/**
 * Rillogarit objektivat e ruajtura nga sot e tutje (pas ruajtjes së profilit ose një korrigjimi), me
 * të njëjtin lloj dite dhe të njëjtën peshë; ato të kaluara mbeten.
 */
export async function refreshSavedTargets(store: LocalStore, profile: TargetsProfile, today: string) {
  const row = await settingsRow(store)
  const sessionsPerWeek = Array.isArray(row?.training_days) ? row.training_days.length : 4
  for (const saved of await store.all('nutrition_targets')) {
    const date = String(saved.date)
    if (date < today || saved.bodyweight_kg === null || saved.bodyweight_kg === undefined) continue
    const { macros } = targetsFor(profile, { weightKg: Number(saved.bodyweight_kg), dayType: saved.day_type as DayType, date, sessionsPerWeek })
    await store.put('nutrition_targets', { id: saved.id, kcal: macros.kcal, protein_g: macros.proteinG, carbs_g: macros.carbsG, fat_g: macros.fatG })
  }
}
