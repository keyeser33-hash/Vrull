import { currentI18n } from '@/i18n'
import { localDate, shiftDate } from '@/lib/calendar'
import { foodDate } from '@/nutrition/food-day'
import { mondayOf, weekCardMonday } from '@/progress/weekly-goals'
import { planReminders } from '@/reminders/plan'
import { createDatabase } from './db'
import { completeOnboarding } from './profile'
import { reminderInput } from './reminders'
import { createLocalStore } from './store'
import { weekSummary, weekWithData } from './weekly-goals'

// Java e nisjes (Vala 25, V220d): ka përmbledhje, dhe rrethi te Sot, njoftimi i së dielës dhe faqja lexojnë të njëjtin
// kusht. 21.12.2026 është e hënë; "00:30" është dita kalendarike pas mesnate (dita e ushqimit është ende dje, V46).

const USER = '11111111-1111-4111-8111-111111111111'
const PROFILE = { weightKg: 80, trainingDays: [1, 3, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' }
const at = (date: string, time: string) => new Date(`${date}T${time}:00`)

async function onboarded(date: string, time: string) {
  let clock = at(date, time)
  const store = createLocalStore(createDatabase(`week-start-${crypto.randomUUID()}`), { userId: () => USER, now: () => clock })
  await completeOnboarding(store, PROFILE, () => clock)
  return { store, setClock: (next: Date) => (clock = next) }
}

describe('java e nisjes', () => {
  const days = Array.from({ length: 7 }, (_, index) => shiftDate('2026-12-21', index))

  it.each(days.flatMap((date) => ['10:00', '21:00', '23:30', '00:30'].map((time) => [date, time])))('nisja %s %s', async (date, time) => {
    const context = await onboarded(date, time)
    const { store, setClock } = context
    const started = mondayOf(date)
    const startedFood = mondayOf(foodDate(at(date, time), '07:00'))
    // Njoftimi i së dielës i planifikuar tani: vetëm për një javë që ka përmbledhje me të dhëna.
    const planned = planReminders(await reminderInput(store, at(date, time)), currentI18n()).filter((item) => item.kind === 'week')
    for (const item of planned) {
      setClock(item.at)
      expect(await weekWithData(store, item.data!.date as string)).toBe(item.data!.date)
      expect(await weekSummary(store, item.data!.date as string)).not.toBeNull()
    }
    // Java e peshës së hapave të parë njoftohet, kur e diela e saj 20:00 s'ka kaluar.
    const sunday = shiftDate(started, 6)
    if (date < sunday || time < '20:00') expect(planned.map((item) => item.data!.date)).toContain(started)
    // Rrethi, faqja dhe karta: nga e diela 20:10 te e hëna.
    for (const now of [at(sunday, '20:10'), at(shiftDate(sunday, 1), '00:30'), at(shiftDate(sunday, 1), '09:00')]) {
      if (now < at(date, time)) continue
      setClock(now)
      const monday = weekCardMonday(now)!
      const ring = await weekWithData(store, monday)
      expect(ring).toBe(started)
      expect(await weekSummary(store, monday)).not.toBeNull()
    }
    // Një javë e nisjes pa asnjë të dhënë (nisja pas mesnate të hënën): as rreth, as faqe.
    if (startedFood < started) {
      setClock(at(date, '09:00'))
      expect(localDate(at(date, '09:00'))).toBe(date)
      expect(await weekWithData(store, startedFood)).toBeNull()
      expect(await weekSummary(store, startedFood)).toBeNull()
    }
  })

  it('pas mesnate me ushqim: java e ditës së ushqimit ka përmbledhje dhe rreth', async () => {
    // E hënë 28.12, 00:30: dita e ushqimit është e diela 27.
    const { store } = await onboarded('2026-12-28', '00:30')
    await store.put('diary_entries', { date: '2026-12-27', meal: 'dinner', food_id: null, grams: 100, kcal: 500, protein_g: 30, carbs_g: 0, fat_g: 0, logged_at: at('2026-12-28', '00:35').toISOString() })
    expect(await weekWithData(store, '2026-12-21')).toBe('2026-12-21')
    expect(await weekSummary(store, '2026-12-21')).toMatchObject({ monday: '2026-12-21', goals: { training: { done: 0, target: 0, met: null } }, streak: 0 })
  })

  it('java para nisjes mbetet pa përmbledhje', async () => {
    const { store, setClock } = await onboarded('2026-12-27', '10:00')
    setClock(at('2026-12-28', '09:00'))
    expect(await weekSummary(store, '2026-12-14')).toBeNull()
  })
})
