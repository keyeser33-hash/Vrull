import { localDate, shiftDate } from '@/lib/calendar'
import { sessionFoodDate } from '@/nutrition/food-day'
import type { DayType } from '@/nutrition/targets'
import type { MissedInput } from '@/program/missed-day'
import { isMissed } from '@/program/missed-day'
import { isPaused, type PauseSpan } from '@/program/pause'
import { currentFoodDate, setDayType } from './nutrition'
import { readPauses } from './pause'
import { readProfile } from './profile'
import { readGaps } from './programme-gap'
import { programmeStart } from './programme-start'
import { daySessions, isFree } from './session-days'
import { settingsRow } from './settings-row'
import { readTargetsProfile } from './targets-profile'
import type { LocalStore } from './store'
import type { LocalRow } from './tables'
import { pickedDate, readTodayPick } from './today-pick'
import { activeProgram } from './training'

// Dita e humbur (V38, V2-E2-09) në bazë: ditët e stërvitjes nga hapat e para, seancat (të bëra, të
// kapërcyera ose të hapura) dhe llojet e ditëve të zgjedhura me dorë. "Po" dhe "Jo" ruhen si lloji i
// ditës së sotme (`setDayType`), si ndërrimi me dorë te Ushqimi, që objektivat, vaktet dhe
// rikujtuesit ta ndjekin vetë.

const dayAfter = (date: Date) => localDate(new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1))

export async function readMissedInput(store: LocalStore): Promise<MissedInput> {
  const [profile, settings, sessions, targets, choices, pauses, picked] = await Promise.all([
    readProfile(store),
    settingsRow(store),
    daySessions(store),
    store.all('nutrition_targets'),
    store.all('daily_choices'),
    readPauses(store),
    pickedDate(store),
  ])
  const started = programmeStart(settings)
  return {
    trainingDays: profile.trainingDays,
    // Dita e hapave të para nuk numërohet: kush instalon në mbrëmje një ditë stërvitjeje nuk e ka humbur atë.
    startedOn: typeof settings?.onboarded_at === 'string' ? dayAfter(new Date(settings.onboarded_at)) : null,
    programmeFrom: started ? dayAfter(new Date(`${started}T12:00:00`)) : null,
    // Një seancë pas mesnate ka dy data: ditën e ushqimit që po mbaronte (V207) dhe atë të kalendarit, që Sot e tregon
    // "e bërë". Vlejnë të dyja, që asnjëra ditë të mos quhet e humbur.
    sessionDates: [...new Set(sessions.flatMap((row) => [sessionFoodDate(row, profile.wakeTime), String(row.date).slice(0, 10)]))],
    programmeDates: [...new Set(sessions.filter((row) => row.status === 'completed' && !isFree(row)).flatMap((row) => [sessionFoodDate(row, profile.wakeTime), String(row.date).slice(0, 10)]))],
    // Stërvitja e zgjedhur për sot (V242), kur dita s'u bë pushim me dorë pas saj dhe s'është në pauzë (V233).
    dayTypes: { ...(picked && !isPaused(pauses, picked) && { [picked]: 'training' as const }), ...chosenDayTypes(targets, choices, pauses) },
    reopened: await reopenedDate(store),
    pauses,
    gaps: await readGaps(store),
    pastDays: (await readTargetsProfile(store)).past,
  }
}

/** Sot, kur stërvitja e zgjedhur për të (V242) pret ende: e sotmja s'është ajo e radhës. */
async function reopenedDate(store: LocalStore): Promise<string | null> {
  // Programi ndërtohet vetëm kur ka një zgjedhje.
  if (!(await readTodayPick(store))) return null
  const loaded = await activeProgram(store)
  return loaded && loaded.pointer !== loaded.queue ? localDate(store.now()) : null
}

/**
 * Llojet e ditëve të zgjedhura: ato me dorë (`nutrition_targets`) dhe "Shtyje për nesër" (V50), që vlen edhe pa
 * objektiva të ruajtur (pa peshë nuk ka rresht). Dita e shtyrë mbetet pushim sa shtyrja vlen; e nesërmja e saj
 * ndjek zgjedhjen me dorë kur ka një, p.sh. e bërë pushim nga Ushqimi. Brenda një pauze (V233) shtyrja nuk e bën të
 * nesërmen ditë stërvitjeje.
 */
function chosenDayTypes(targets: readonly LocalRow[], choices: readonly LocalRow[], pauses: readonly PauseSpan[]): Record<string, DayType> {
  const postponed = choices
    .filter((row) => row.choice === 'tomorrow')
    .map((row) => String(row.date).slice(0, 10))
    .sort()
  const manual = targets.filter((row) => row.is_manual).map((row) => [String(row.date).slice(0, 10), row.day_type === 'training' ? 'training' : 'rest'] as const)
  return {
    ...Object.fromEntries(postponed.map((date) => shiftDate(date, 1)).filter((date) => !isPaused(pauses, date)).map((date) => [date, 'training' as const])),
    ...Object.fromEntries(manual),
    ...Object.fromEntries(postponed.map((date) => [date, 'rest' as const])),
  }
}

/**
 * Dita e parë e humbur pas seancës së fundit, brenda 7 ditëve: kur stërvitja e radhës duhej bërë
 * (Programi e thotë te stërvitja e radhës). Null kur nuk ka.
 */
export function firstMissedSinceLastSession(input: MissedInput, today: string): string | null {
  const last = [...input.sessionDates].filter((date) => date <= today).sort().at(-1) ?? null
  for (let offset = 7; offset >= 1; offset--) {
    const day = new Date(`${today}T12:00:00`)
    day.setDate(day.getDate() - offset)
    const date = localDate(day)
    if ((last === null || date > last) && isMissed(input, date, today)) return date
  }
  return null
}

/**
 * "Po": sot bëhet ditë stërvitjeje (objektivat, vaktet rreth stërvitjes); "Jo": mbetet pushim. "Sot"
 * është dita e ushqimit (V46), si te pyetja.
 */
export async function answerMissedDay(store: LocalStore, train: boolean) {
  await setDayType(store, await currentFoodDate(store, store.now()), train ? 'training' : 'rest')
}
