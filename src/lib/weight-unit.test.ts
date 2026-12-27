import { createFormat, NBSP } from '@/i18n/format'
import { createWeightUnitStore, formatWeight, fromKg, parseWeight, roundToStep, stepsKgFor, stepWeight, toKg, weightStep } from './weight-unit'

const sq = createFormat('sq', { localeData: false })
const en = createFormat('en', { localeData: false })

describe('njësia e peshës (V115)', () => {
  beforeEach(() => window.localStorage.clear())

  it('lb hyn si kg me dy shifra, kg mbetet siç është', () => {
    expect(toKg(100, 'lb')).toBe(45.36)
    expect(toKg(225, 'lb')).toBe(102.06)
    expect(toKg(62.5, 'kg')).toBe(62.5)
    expect(fromKg(45.36, 'lb')).toBeCloseTo(100, 1)
    expect(fromKg(80, 'kg')).toBe(80)
  })

  it('formaton me hapësirën që nuk thyhet, në të dyja gjuhët', () => {
    expect(formatWeight(sq, 80, 'kg')).toBe(`80${NBSP}kg`)
    expect(formatWeight(sq, 80, 'lb')).toBe(`176,4${NBSP}lb`)
    expect(formatWeight(en, 80, 'lb')).toBe(`176.4${NBSP}lb`)
    expect(formatWeight(sq, 62.5, 'kg', { minDigits: 1, maxDigits: 1 })).toBe(`62,5${NBSP}kg`)
    expect(formatWeight(sq, 45.36, 'lb')).toBe(`100${NBSP}lb`)
  })

  it('parseWeight pranon presjen dhe pikën dhe kthen kg', () => {
    expect(parseWeight('62,5', 'kg')).toBe(62.5)
    expect(parseWeight('225', 'lb')).toBe(102.06)
    expect(parseWeight(' ', 'kg')).toBeNull()
    expect(parseWeight('abc', 'lb')).toBeNull()
    expect(parseWeight('-5', 'kg')).toBeNull()
  })

  it('hapat në lb: shufra dhe EZ 5, dumbbell 5, kabllo dhe makineri 10, kettlebell 5', () => {
    expect(weightStep('barbell', 'lb', {})).toBe(5)
    expect(weightStep('ez_bar', 'lb', {})).toBe(5)
    expect(weightStep('dumbbell', 'lb', {})).toBe(5)
    expect(weightStep('cable', 'lb', {})).toBe(10)
    expect(weightStep('machine', 'lb', {})).toBe(10)
    expect(weightStep('kettlebell', 'lb', {})).toBe(5)
  })

  it('hapat në kg: parazgjedhjet e §7 dhe weight_steps i personalizuar', () => {
    expect(weightStep('barbell', 'kg', {})).toBe(2.5)
    expect(weightStep('dumbbell', 'kg', { dumbbell: 1 })).toBe(1)
    // weight_steps vlen vetëm në kg
    expect(weightStep('dumbbell', 'lb', { dumbbell: 1 })).toBe(5)
  })

  it('stepsKgFor jep hapat në kg për motorin: lb të saktë, kg të personalizuar', () => {
    expect(stepsKgFor('kg', { cable: 4 })).toEqual({ cable: 4 })
    const steps = stepsKgFor('lb', { cable: 4 })
    expect(steps.barbell).toBeCloseTo(2.26796, 4)
    expect(steps.cable).toBeCloseTo(4.53592, 4)
  })

  it('roundToStep rrumbullakos poshtë te hapi në njësinë e zgjedhur', () => {
    // 100 kg = 220,46 lb: poshtë te 5 lb është 220 lb
    expect(fromKg(roundToStep(100, 'lb', 5), 'lb')).toBeCloseTo(220, 1)
    expect(roundToStep(100, 'kg', 2.5)).toBe(100)
    expect(roundToStep(101, 'kg', 2.5)).toBe(100)
  })

  it('stepWeight shton hapin në njësinë e shfaqur dhe kthen kg', () => {
    // 100 lb + 5 lb = 105 lb
    expect(stepWeight(45.36, 1, 5, 'lb')).toBe(47.63)
    expect(stepWeight(47.63, -1, 5, 'lb')).toBe(45.36)
    expect(stepWeight(60, 1, 2.5, 'kg')).toBe(62.5)
    expect(stepWeight(1, -1, 5, 'lb')).toBe(0)
  })

  it('kopja në telefon: parazgjedhja kg, ruhet dhe njofton dëgjuesit', () => {
    const store = createWeightUnitStore()
    expect(store.get()).toBe('kg')
    const listener = vi.fn()
    store.subscribe(listener)
    store.set('lb')
    store.set('lb')
    expect(listener).toHaveBeenCalledTimes(1)
    expect(createWeightUnitStore().get()).toBe('lb')
  })
})

describe('V267b: lb ecin mbi vlera të plota të hapit (KG2)', () => {
  it.each([0, 45, 135, 225])('20 prekje lart dhe poshtë nga %i lb, me çdo hap', (start) => {
    for (const step of [2.5, 5, 10]) {
      let kg = toKg(start, 'lb')
      for (let tap = 1; tap <= 20; tap++) {
        kg = stepWeight(kg, 1, step, 'lb')
        expect(fromKg(kg, 'lb').toFixed(1)).toBe((start + tap * step).toFixed(1))
      }
      for (let tap = 19; tap >= 0; tap--) {
        kg = stepWeight(kg, -1, step, 'lb')
        expect(fromKg(kg, 'lb').toFixed(1).replace('-', '')).toBe((start + tap * step).toFixed(1))
      }
    }
  })

  it('një vlerë e rrëshqitur më parë (140,1) kthehet te hapi', () => {
    const drifted = toKg(140.1, 'lb')
    expect(fromKg(stepWeight(drifted, 1, 10, 'lb'), 'lb').toFixed(1)).toBe('150.0')
    expect(fromKg(stepWeight(toKg(109.9, 'lb'), -1, 5, 'lb'), 'lb').toFixed(1)).toBe('105.0')
  })

  it('një vlerë e shkruar me dorë larg hapit mbetet', () => {
    expect(fromKg(stepWeight(toKg(137.5, 'lb'), 1, 5, 'lb'), 'lb').toFixed(1)).toBe('142.5')
  })
})
