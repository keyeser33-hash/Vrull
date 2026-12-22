import type { MealKey } from '@/nutrition/meals'
import type { ReminderActionId } from '@/reminders/plan'
import { logTemplateMeal, setDayType } from './nutrition'
import { readSchedule, skippedOn } from './schedule-settings'
import { setSupplementTaken, supplementFoodIds } from './supplements'
import type { LocalStore } from './store'
import { addWater } from './water'

// Butonat te rikujtuesit (V37, V2-E2-08): telefoni i ruan në një radhë native (RemindersPlugin) edhe
// kur app-i fle ose është mbyllur; app-i i zbaton këtu sapo hapet ose kthehet, një herë secilin.
// "Kthe mbrapsht" heq rreshtat që krijoi veprimi; çfarë krijoi çdo veprim mbahet te `AppliedLog`.

export interface QueuedReminderAction {
  /** Id e prekjes, e vetme. */
  id: string
  action: ReminderActionId | 'undo'
  key: string
  data: { date: string; meal?: MealKey; meals?: MealKey[]; supplementIds?: string[]; ml?: number } | null
  /** Kur u prek, ms (V176d); radhët e vjetra mund të mos e kenë. */
  at?: number
  /** Për "undo": prekja që kthehet. */
  target?: string
}

/** Rreshtat që krijoi një veprim, për "Kthe mbrapsht". */
export interface AppliedRecord {
  diary: string[]
  supplements: string[]
  water: string[]
}

export interface AppliedLog {
  get(id: string): AppliedRecord | undefined
  set(id: string, record: AppliedRecord): void
  delete(id: string): void
}

const EMPTY: AppliedRecord = { diary: [], supplements: [], water: [] }

async function takeSupplements(store: LocalStore, date: string, meal: MealKey, ids: readonly string[]) {
  const created: { logs: string[]; diary: string[] } = { logs: [], diary: [] }
  for (const supplementId of ids) {
    const { log, diary } = await setSupplementTaken(store, { date, supplementId, meal }, true)
    if (log) created.logs.push(log)
    if (diary) created.diary.push(diary)
  }
  return created
}

/** Vakti që s'është as i shënuar (pa numëruar proteinën "E mora"), as i kapërcyer. */
async function mealOpen(store: LocalStore, date: string, meal: MealKey) {
  const supplementFoods = await supplementFoodIds(store)
  const logged = (await store.where('diary_entries', 'date', date)).some((row) => row.meal === meal && !supplementFoods.has(String(row.food_id)))
  return !logged && !skippedOn((await readSchedule(store)).plan, date).includes(meal)
}

/** Ora e prekjes kur është e besueshme dhe jo në të ardhmen; përndryshe tani. */
function tappedAt(store: LocalStore, at: unknown): Date {
  const now = store.now()
  return typeof at === 'number' && Number.isFinite(at) && at > 0 && at <= now.getTime() ? new Date(at) : now
}

/** Zbatimet që po vazhdojnë, sipas regjistrit: një zbatim i ri pret të mëparshmin. */
const running = new WeakMap<AppliedLog, Promise<unknown>>()

/**
 * Zbaton veprimet me radhë dhe kthen id-të që mund të hiqen nga radha native. Dy thirrje njëkohësisht
 * (dëgjuesi i prekjeve dhe plani) rreshtohen, që e dyta ta shohë të zbatuar çfarë bëri e para.
 */
export function applyReminderActions(store: LocalStore, actions: readonly QueuedReminderAction[], applied: AppliedLog): Promise<string[]> {
  const previous = running.get(applied) ?? Promise.resolve()
  const next = previous.catch(() => {}).then(() => applyInOrder(store, actions, applied))
  running.set(applied, next)
  return next
}

async function applyInOrder(store: LocalStore, actions: readonly QueuedReminderAction[], applied: AppliedLog): Promise<string[]> {
  const handled: string[] = []
  for (const entry of actions) {
    // Një veprim i zbatuar më parë (app-i u mbyll para se ta hiqte nga radha) nuk përsëritet.
    if (applied.get(entry.id)) {
      handled.push(entry.id)
      continue
    }
    const data = entry.data
    const record: AppliedRecord = { diary: [], supplements: [], water: [] }
    if (entry.action === 'undo') {
      const target = entry.target ? applied.get(entry.target) : undefined
      if (target) {
        for (const id of target.diary) await store.remove('diary_entries', id)
        for (const id of target.supplements) await store.remove('supplement_logs', id)
        for (const id of target.water) await store.remove('water_logs', id)
        applied.set(entry.target!, EMPTY)
      }
    } else if (data) {
      if (entry.action === 'ate' && data.meal) {
        // "Si në plan" nuk regjistron dy herë një vakt që u regjistrua ndërkohë te app-i; proteina e
        // shënuar "E mora" nuk është vakt. Suplementet para planit: proteina zë vendin e pluhurit të tij.
        const supplementFoods = await supplementFoodIds(store)
        const existing = (await store.where('diary_entries', 'date', data.date)).filter((row) => row.meal === data.meal && !supplementFoods.has(String(row.food_id)))
        const taken = await takeSupplements(store, data.date, data.meal, data.supplementIds ?? [])
        record.supplements = taken.logs
        record.diary = [...taken.diary]
        if (existing.length === 0) record.diary.push(...(await logTemplateMeal(store, data.date, data.meal)))
      } else if (entry.action === 'plan' && Array.isArray(data.meals)) {
        // "Krejt si në plan" (V172c): vetëm vaktet ende të hapura, pa suplementet.
        for (const meal of data.meals) {
          if (await mealOpen(store, data.date, meal)) record.diary.push(...(await logTemplateMeal(store, data.date, meal)))
        }
      } else if (entry.action === 'took' && data.meal) {
        const taken = await takeSupplements(store, data.date, data.meal, data.supplementIds ?? [])
        record.supplements = taken.logs
        record.diary = taken.diary
      } else if (entry.action === 'drank') {
        record.water = [await addWater(store, data.date, tappedAt(store, entry.at), data.ml)]
      } else if (entry.action === 'yes' || entry.action === 'no') {
        await setDayType(store, data.date, entry.action === 'yes' ? 'training' : 'rest')
      }
    }
    applied.set(entry.id, record)
    handled.push(entry.id)
  }
  return handled
}

/** `AppliedLog` në kujtesë (provat) ose mbi një ruajtje të thjeshtë (telefoni). */
export function appliedLog(storage?: Pick<Storage, 'getItem' | 'setItem'>, key = 'vrull.reminderActions', keep = 100): AppliedLog {
  const read = (): [string, AppliedRecord][] => {
    try {
      return JSON.parse(storage?.getItem(key) ?? '[]') as [string, AppliedRecord][]
    } catch {
      return []
    }
  }
  let memory: [string, AppliedRecord][] = storage ? read() : []
  const save = () => {
    memory = memory.slice(-keep)
    try {
      storage?.setItem(key, JSON.stringify(memory))
    } catch {
      // Pa ruajtje: veprimet mbeten të zbatuara një herë brenda kësaj hapjeje.
    }
  }
  return {
    get: (id) => (storage ? read() : memory).find(([entry]) => entry === id)?.[1],
    set: (id, record) => {
      if (storage) memory = read()
      memory = [...memory.filter(([entry]) => entry !== id), [id, record]]
      save()
    },
    delete: (id) => {
      if (storage) memory = read()
      memory = memory.filter(([entry]) => entry !== id)
      save()
    },
  }
}
