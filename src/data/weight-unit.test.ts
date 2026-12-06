import { createWeightUnitStore } from '@/lib/weight-unit'
import { createDatabase } from './db'
import { completeOnboarding } from './profile'
import { createLocalStore } from './store'
import { PENDING } from './tables'
import { adoptSavedWeightUnit, chooseWeightUnit, savedWeightUnit } from './weight-unit'

// Njësia e peshës ruhet te user_settings.weight_unit dhe sinkronizohet si sfondi (V115).
const USER = '11111111-1111-4111-8111-111111111111'

function setup() {
  const db = createDatabase(`weight-unit-${crypto.randomUUID()}`)
  const store = createLocalStore(db, { userId: () => USER })
  return { db, store }
}

const onboard = (store: ReturnType<typeof setup>['store']) =>
  completeOnboarding(store, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' })

describe('njësia e peshës te cilësimet e sinkronizuara', () => {
  beforeEach(() => window.localStorage.clear())

  it('pa rresht cilësimesh vlen vetëm në telefon', async () => {
    const { store } = setup()
    const phone = createWeightUnitStore()
    await chooseWeightUnit(store, 'lb', phone)
    expect(phone.get()).toBe('lb')
    expect(await savedWeightUnit(store)).toBeNull()
  })

  it('zgjedhja ruhet te rreshti dhe pret dërgimin', async () => {
    const { db, store } = setup()
    await onboard(store)
    const phone = createWeightUnitStore()
    await chooseWeightUnit(store, 'lb', phone)
    expect(await savedWeightUnit(store)).toBe('lb')
    const [row] = await db.user_settings.toArray()
    expect(row.weight_unit).toBe('lb')
    expect(row._dirty).toBe(PENDING)
  })

  it('njësia e ruajtur fiton pas sinkronizimit (p.sh. nga një telefon tjetër)', async () => {
    const { db, store } = setup()
    await onboard(store)
    const [row] = await db.user_settings.toArray()
    await db.user_settings.put({ ...row, weight_unit: 'lb' })
    const phone = createWeightUnitStore()
    expect(phone.get()).toBe('kg')
    await adoptSavedWeightUnit(store, phone)
    expect(phone.get()).toBe('lb')
  })

  it('një vlerë e panjohur zëvendësohet me njësinë e telefonit', async () => {
    const { db, store } = setup()
    await onboard(store)
    const [row] = await db.user_settings.toArray()
    await db.user_settings.put({ ...row, weight_unit: 'stone' })
    const phone = createWeightUnitStore()
    phone.set('lb')
    await adoptSavedWeightUnit(store, phone)
    expect(phone.get()).toBe('lb')
    expect(await savedWeightUnit(store)).toBe('lb')
  })
})
