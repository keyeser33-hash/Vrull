import { i18nFor } from '@/i18n'
import { planReminders } from '@/reminders/plan'
import { saveDailyState } from './daily-state'
import { createDatabase } from './db'
import { nutritionDay, setDayType } from './nutrition'
import { endPause, startPause } from './pause'
import { completeOnboarding } from './profile'
import { muteIgnored, muteReminders, reminderInput, reminderSettings, setMeasurementDay, setQuietHours, setReminderToggle, unmuteReminders } from './reminders'
import { createLocalStore } from './store'
import { ensureSupplements } from './supplements'
import { setTargetsChoice } from './targets-profile'

const USER = '11111111-1111-4111-8111-111111111111'

async function setup() {
  const store = createLocalStore(createDatabase(`reminders-${crypto.randomUUID()}`), { userId: () => USER })
  await completeOnboarding(store, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' }, () => new Date('2026-12-01T08:00:00'))
  // Lista e §10 vlen me "Plani i Jimit" te objektivat (V109).
  await setTargetsChoice(store, 'jim', '2026-12-01')
  await ensureSupplements(store)
  return store
}

describe('dita e kthimit nga pauza (V258c)', () => {
  it('pauza tri javë njofton ditën e kthimit; një stërvitje e lirë nuk e mbyll, "Kthehu tani" e lëviz', async () => {
    let now = new Date('2026-12-09T06:00:00')
    const store = createLocalStore(createDatabase(`return-${crypto.randomUUID()}`), { userId: () => USER, now: () => now })
    await completeOnboarding(store, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' }, () => new Date('2026-12-01T08:00:00'))
    const returns = async () => planReminders(await reminderInput(store, now), i18nFor('sq')).filter((item) => item.title.startsWith('Programi vazhdon sot')).map((item) => item.at.toDateString())
    expect(await returns()).toEqual([])
    await startPause(store, { reason: 'travel', returnsOn: '2026-12-29' })
    expect(await returns()).toEqual([new Date('2026-12-29T12:00:00').toDateString()])
    await store.put('workout_sessions', { date: '2026-12-09', status: 'completed', program_id: null, started_at: now.toISOString(), ended_at: now.toISOString() })
    expect(await returns()).toEqual([new Date('2026-12-29T12:00:00').toDateString()])
    now = new Date('2026-12-14T06:00:00')
    await endPause(store)
    expect(await returns()).toEqual([new Date('2026-12-14T12:00:00').toDateString()])
  })
})

describe('rikujtuesit ndjekin llojin e ditës të Ushqimit (V260f)', () => {
  async function restWednesday() {
    const now = new Date('2026-12-09T12:00:00')
    const store = createLocalStore(createDatabase(`trained-${crypto.randomUUID()}`), { userId: () => USER, now: () => now })
    await completeOnboarding(store, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' }, () => new Date('2026-12-01T08:00:00'))
    const planned = async () => planReminders(await reminderInput(store, now), i18nFor('sq'))
    const on = async (kind: string) => (await planned()).filter((item) => item.kind === kind && item.at.getDate() === 9 && item.at > now).map((item) => `${item.at.toTimeString().slice(0, 5)} ${item.title} ${item.body}`)
    const train = () => store.put('workout_sessions', { date: '2026-12-09', status: 'completed', program_id: null, started_at: '2026-12-09T07:30:00.000Z', ended_at: '2026-12-09T08:20:00.000Z' })
    return { store, now, on, train }
  }

  it('një stërvitje e bërë në ditë pushimi: vaktet dhe uji si ditë stërvitjeje, rikujtuesit e stërvitjes jo', async () => {
    const { store, now, on, train } = await restWednesday()
    const rest = await on('meal')
    const restWater = (await reminderInput(store, now)).smart!.waterTargets['2026-12-09']
    await train()
    const day = await nutritionDay(store, '2026-12-09', now)
    expect(day.dayType).toBe('training')
    const after = await on('meal')
    expect(after).not.toEqual(rest)
    const dinner = day.meals.find((meal) => meal.meal === 'dinner')!
    expect(after.some((line) => line.includes(dinner.time) && line.includes('Darka'))).toBe(true)
    expect((await reminderInput(store, now)).smart!.waterTargets['2026-12-09']).toBeGreaterThan(restWater)
    expect(await on('training')).toEqual([])
  })

  it('edhe në pauzë; lloji i zgjedhur me dorë mbetet', async () => {
    const { store, now, on, train } = await restWednesday()
    await startPause(store, { reason: 'travel', returnsOn: '2026-12-20' })
    const rest = await on('meal')
    await train()
    expect(await on('meal')).not.toEqual(rest)
    await setDayType(store, '2026-12-09', 'rest')
    expect((await nutritionDay(store, '2026-12-09', now)).dayType).toBe('rest')
    expect(await on('meal')).toEqual(rest)
  })
})

describe('cilësimet e rikujtuesve', () => {
  it('parazgjedhja: të gjitha ndezur, matja të dielën; ndryshimet ruhen', async () => {
    const store = await setup()
    const empty = { quiet: null, muted: {}, resumed: {}, lead: 30, water: 'meals' }
    expect(await reminderSettings(store)).toEqual({ toggles: { meals: true, supplements: true, training: true, measurements: true, water: true, week: true, month: true }, measurementDay: 7, ...empty })
    await setReminderToggle(store, 'meals', false)
    await setMeasurementDay(store, 1)
    expect(await reminderSettings(store)).toEqual({ toggles: { meals: false, supplements: true, training: true, measurements: true, water: true, week: true, month: true }, measurementDay: 1, ...empty })
    // Raporti i muajit (V120): i ndezur si parazgjedhje, fiket si çelësat e tjerë.
    await setReminderToggle(store, 'month', false)
    expect((await reminderSettings(store)).toggles).toMatchObject({ meals: false, month: false, week: true })
  })

  it('orët e qeta dhe heshtja (V37) ruhen te i njëjti jsonb pa prekur çelësat', async () => {
    const store = await setup()
    await setReminderToggle(store, 'water', false)
    await setQuietHours(store, { from: '12:30', to: '14:00' })
    await muteReminders(store, ['meal'], '2026-12-14')
    expect(await reminderSettings(store)).toMatchObject({ toggles: { water: false, meals: true }, quiet: { from: '12:30', to: '14:00' }, muted: { meal: '2026-12-14' } })
    await unmuteReminders(store, 'meal', '2026-12-15')
    await setQuietHours(store, null)
    expect(await reminderSettings(store)).toMatchObject({ toggles: { water: false }, quiet: null, muted: {}, resumed: { meal: '2026-12-15' } })
  })

  it('të dhënat e planit: oraret, stërvitja e radhës, suplementet dhe ditët e ndryshuara me dorë', async () => {
    const store = await setup()
    await store.put('nutrition_targets', { date: '2026-12-09', day_type: 'training', kcal: 3625, protein_g: 328, carbs_g: 333, fat_g: 108, is_manual: true })
    const input = await reminderInput(store, new Date('2026-12-09T06:00:00'))
    expect(input).toMatchObject({
      days: 7,
      wakeTime: '07:00',
      sleepTime: '23:00',
      trainingTime: '18:00',
      trainingDays: [1, 2, 4, 5],
      measurementDay: 7,
      nextWorkout: { blockName: 'Java 0', blockWeeks: 1, week: 1, run: 1, dayNumber: 1 },
      dayTypes: { '2026-12-09': 'training' },
    })
    expect(input.supplements).toHaveLength(10)
  })

  it('ditët me check-in (V50) shkojnë te plani, që rikujtuesi të pyesë vetëm në ditët pa të', async () => {
    const store = await setup()
    expect((await reminderInput(store, new Date('2026-12-09T06:00:00'))).checkedIn).toEqual([])
    await saveDailyState(store, '2026-12-09', { mood: 3, energy: 3, sleepMinutes: 420, sleepQuality: 3, soreness: 0, soreGroups: [] })
    await saveDailyState(store, '2026-11-01', { mood: 3, energy: 3, sleepMinutes: 420, sleepQuality: 3, soreness: 0, soreGroups: [] })
    expect((await reminderInput(store, new Date('2026-12-09T06:00:00'))).checkedIn).toEqual(['2026-12-09'])
  })
})

import { saveWeatherPlace } from './weather-place'

describe('rikujtuesit e zgjuar: të dhënat', () => {
  it('të regjistruarat, objektivi i ujit sipas ditës dhe Plani im', async () => {
    const store = await setup()
    await store.put('diary_entries', { date: '2026-12-07', meal: 'lunch', kcal: 500, protein_g: 30, carbs_g: 50, fat_g: 10, logged_at: '2026-12-07T12:00:00.000Z' })
    await store.put('water_logs', { date: '2026-12-07', ml: 250, logged_at: '2026-12-07T09:00:00.000Z' })
    await store.put('water_logs', { date: '2026-12-07', ml: 250, logged_at: '2026-12-07T10:00:00.000Z' })
    const { smart } = await reminderInput(store, new Date('2026-12-07T13:00:00'))
    expect(smart).toMatchObject({ maxDaily: 5, quiet: null, muted: {}, lead: 30, water: 'meals', closeDay: { only: false } })
    expect(smart!.logged.meals).toEqual(['2026-12-07|lunch'])
    expect(smart!.logged.water['2026-12-07']).toEqual([
      { ml: 250, at: Date.parse('2026-12-07T09:00:00.000Z') },
      { ml: 250, at: Date.parse('2026-12-07T10:00:00.000Z') },
    ])
    // 80 kg: 2 750 ml, +500 në ditët e stërvitjes (e hëna dhe e marta; e mërkura pushim).
    expect([smart!.waterTargets['2026-12-07'], smart!.waterTargets['2026-12-09']]).toEqual([3250, 2750])
    expect(Object.keys(smart!.plan.training ?? {})).toContain('pre_workout')
    expect(smart!.plan.rest?.lunch?.items.length).toBeGreaterThan(0)
  })

  it('shtesa e vapës (V127): datat me temperaturë të ruajtur e marrin, datat e ardhshme jo', async () => {
    const store = await setup()
    await saveWeatherPlace(store, { name: 'Tiranë', lat: 41.33, lon: 19.82, country: 'Shqipëri' })
    await store.saveWeatherDay({ date: '2026-12-07', maxC: 31, lat: 41.33, lon: 19.82, readAt: '2026-12-07T08:00:00.000Z' })
    const { smart } = await reminderInput(store, new Date('2026-12-07T13:00:00'))
    // 3 250 ml me +500 ml vapë; e mërkura (e ardhshme, pa rresht) mbetet 2 750.
    expect([smart!.waterTargets['2026-12-07'], smart!.waterTargets['2026-12-09']]).toEqual([3750, 2750])
  })

  it('heshtja vetë: vaktet e injoruara 3 ditë rresht heshtin; një vakt i regjistruar e ndërpret', async () => {
    const store = await setup()
    const entry = (date: string, meal = 'lunch') => ({ key: `meal|${date}|${meal}`, kind: 'meal' as const, date, acted: false })
    const log = [entry('2026-12-11'), entry('2026-12-12'), entry('2026-12-13')]
    await store.put('diary_entries', { date: '2026-12-12', meal: 'lunch', kcal: 500, protein_g: 30, carbs_g: 50, fat_g: 10, logged_at: '2026-12-12T12:00:00.000Z' })
    expect(await muteIgnored(store, log, '2026-12-14')).toEqual([])
    expect(await muteIgnored(store, [...log, entry('2026-12-12', 'dinner')].filter((item) => item.key !== 'meal|2026-12-12|lunch'), '2026-12-14')).toEqual(['meal'])
    expect((await reminderSettings(store)).muted).toEqual({ meal: '2026-12-14' })
    // E heshtur një herë: nuk shkruhet sërish.
    expect(await muteIgnored(store, log.map((item) => ({ ...item, key: item.key.replace('lunch', 'dinner') })), '2026-12-14')).toEqual([])
  })
})
