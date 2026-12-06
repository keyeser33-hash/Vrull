import { isWeightUnit, type WeightUnit, weightUnit as appWeightUnit, type WeightUnitStore } from '@/lib/weight-unit'
import { syncedSetting } from './settings-row'
import type { LocalStore } from './store'

// Njësia e peshës te cilësimet e sinkronizuara (V115): `user_settings.weight_unit`, si sfondi
// (data/background.ts). Telefoni mban kopjen e vet (lib/weight-unit.ts), që asnjë ekran të mos presë bazën.

const setting = syncedSetting<WeightUnit>('weight_unit', isWeightUnit)

/** Njësia e ruajtur te cilësimet, ose null kur nuk ka rresht ose rreshti nuk e ka ende. */
export const savedWeightUnit = (store: LocalStore) => setting.saved(store)

/** Zgjedhja te Pamja ose te hapat e parë. */
export const chooseWeightUnit = (store: LocalStore, next: WeightUnit, phone: WeightUnitStore = appWeightUnit) => setting.choose(store, next, phone)

/** Në nisje dhe pas çdo sinkronizimi. */
export const adoptSavedWeightUnit = (store: LocalStore, phone: WeightUnitStore = appWeightUnit) => setting.adopt(store, phone)
