import { facingAt, litKeys, sessionMuscles } from './session-muscles'

const set = (exerciseId: string, at: string, isWarmup = false) => ({ exerciseId, loggedAt: `2026-11-02T${at}:00`, isWarmup })
const primary = {
  bench: ['pectoralis_major_sternocostal'],
  press: ['deltoid_lateral'],
  dips: ['triceps_brachii'],
  row: ['latissimus_dorsi', 'rhomboid_major'],
  squat: ['rectus_femoris'],
  curl: ['biceps_brachii'],
  calf: ['gastrocnemius'],
  plank: ['rectus_abdominis'],
  unknown: [],
}

describe('muskujt e seancës (V232a)', () => {
  it('grupet sipas radhës që u punuan, pa ngrohjet, secili një herë', () => {
    const steps = sessionMuscles([set('press', '17:10'), set('dips', '17:30'), set('bench', '17:00'), set('squat', '16:50', true), set('bench', '17:40'), set('unknown', '17:50')], primary)
    expect(steps.map((step) => step.id)).toEqual(['gjoksi', 'shpatullat', 'tricepsi'])
    expect(steps[0].keys).toEqual(['pectoralis_major_sternocostal'])
  })

  it('jo më shumë se gjashtë grupe', () => {
    const steps = sessionMuscles(['bench', 'press', 'dips', 'row', 'squat', 'curl', 'calf', 'plank'].map((id, index) => set(id, `17:${10 + index}`)), primary)
    expect(steps).toHaveLength(6)
  })

  it('trupi kthehet mbrapa kur ndizet një muskul që duket vetëm nga aty', () => {
    const steps = sessionMuscles([set('bench', '17:00'), set('press', '17:10'), set('dips', '17:20')], primary)
    expect(steps.map((step) => step.side)).toEqual(['front', 'both', 'back'])
    expect([0, 1, 2, 3].map((lit) => facingAt(steps, lit))).toEqual([false, false, false, true])
  })

  it('pa muskuj përpara nis nga mbrapa; vetëm "të dyja anët" mbetet përpara', () => {
    expect(facingAt(sessionMuscles([set('row', '17:00')], primary), 0)).toBe(true)
    expect(facingAt(sessionMuscles([set('press', '17:00')], primary), 1)).toBe(false)
  })

  it('çelësat e ndezur deri te hapi', () => {
    const steps = sessionMuscles([set('bench', '17:00'), set('dips', '17:20')], primary)
    expect([...litKeys(steps, 0)]).toEqual([])
    expect([...litKeys(steps, 1)]).toEqual(['pectoralis_major_sternocostal'])
    expect([...litKeys(steps, 9)]).toEqual(['pectoralis_major_sternocostal', 'triceps_brachii'])
  })
})
