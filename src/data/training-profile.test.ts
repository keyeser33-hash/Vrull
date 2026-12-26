import { createDatabase } from './db'
import { completeOnboarding } from './profile'
import { startTemplate } from './program-start'
import { templateById } from '@/program/templates'
import { setReminderToggle } from './reminders'
import { createLocalStore } from './store'
import { readTargetsProfile } from './targets-profile'
import { readTrainingProfile, recommendationFor, saveSex, saveTrainingProfile } from './training-profile'

// Profili i stërvitjes (V102): niveli, qëllimi dhe vendi te `user_settings.reminders.training_profile`,
// gjinia te `user_settings.sex`; rekomandimi nga ditët e stërvitjes së përdoruesit.
const USER = '11111111-1111-4111-8111-111111111111'
const at = (date: string, time: string) => new Date(`${date}T${time}:00`)

async function setup(trainingDays = [1, 2, 4, 5]) {
  const store = createLocalStore(createDatabase(`training-profile-${crypto.randomUUID()}`), { userId: () => USER, now: () => at('2026-12-07', '06:00') })
  await completeOnboarding(store, { weightKg: 64, trainingDays, trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' }, () => at('2026-12-06', '08:00'))
  return store
}

describe('profili i stërvitjes', () => {
  it('pa profil: null dhe pa rekomandim', async () => {
    const store = await setup()
    expect(await readTrainingProfile(store)).toBeNull()
    expect(await recommendationFor(store)).toBeNull()
  })

  it('ruhet, lexohet dhe nuk prek rikujtuesit', async () => {
    const store = await setup()
    await setReminderToggle(store, 'water', false)
    await saveTrainingProfile(store, { level: 'intermediate', goal: 'strength', place: 'gym' })
    expect(await readTrainingProfile(store)).toEqual({ level: 'intermediate', goal: 'strength', place: 'gym' })
    await setReminderToggle(store, 'meals', false)
    expect(await readTrainingProfile(store)).toEqual({ level: 'intermediate', goal: 'strength', place: 'gym' })
    const [row] = await store.all('user_settings')
    expect(row.reminders).toMatchObject({ water: false, meals: false })
  })

  it('një vlerë e panjohur nga një version tjetër nuk lexohet', async () => {
    const store = await setup()
    const [row] = await store.all('user_settings')
    await store.put('user_settings', { id: row.id, reminders: { training_profile: { level: 'expert', goal: 'mass', place: 'gym' } } })
    expect(await readTrainingProfile(store)).toBeNull()
  })

  it('gjinia ruhet te profili i objektivave pa i ndezur objektivat personale', async () => {
    const store = await setup()
    await saveSex(store, 'female')
    const targets = await readTargetsProfile(store)
    expect(targets.sex).toBe('female')
    expect(targets.from).toBeNull()
  })

  it('rekomandimi merr gjininë dhe numrin e ditëve të stërvitjes', async () => {
    const store = await setup([1, 3, 5])
    await saveSex(store, 'female')
    await saveTrainingProfile(store, { level: 'beginner', goal: 'mass', place: 'gym' })
    expect(await recommendationFor(store)).toEqual({ id: 'full_body_glutes_3', alternatives: ['full_body_3', 'upper_lower_glutes_4'] })
  })

  it('pas një programi të mbaruar "Për ty" nuk bie nën nivelin e tij dhe nuk është ai vetë (V215)', async () => {
    const store = await setup()
    await saveTrainingProfile(store, { level: 'beginner', goal: 'mass', place: 'gym' })
    await saveSex(store, 'male')
    expect((await recommendationFor(store))!.id).toBe('full_body_3')
    const [state] = await store.all('program_state')
    await store.put('program_state', { id: state.id, completed_at: '2026-12-06T10:00:00Z' })
    const recommended = (await recommendationFor(store))!.id
    expect(templateById(recommended).level).not.toBe('beginner')
    expect(recommended).not.toBe('shortcut_to_size')
    // Edhe xhiroja e mbyllur e mban nivelin.
    await store.put('program_state', { id: state.id, completed_at: null, run: 2 })
    expect(templateById((await recommendationFor(store))!.id).level).not.toBe('beginner')
  })

  it('programi që sapo mbaroi nuk propozohet as pasi nis tjetrin', async () => {
    const store = await setup()
    await saveTrainingProfile(store, { level: 'intermediate', goal: 'mass', place: 'gym' })
    await saveSex(store, 'male')
    const [state] = await store.all('program_state')
    await store.put('program_state', { id: state.id, completed_at: '2026-12-06T10:00:00Z' })
    const next = (await recommendationFor(store))!.id
    await startTemplate(store, next, { program: {}, block: {}, day: {} } as never)
    expect((await recommendationFor(store))!.id).not.toBe('shortcut_to_size')
  })
})
