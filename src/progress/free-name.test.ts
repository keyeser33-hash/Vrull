import { freeName, freeNameOf, freeThemes } from './free-name'

// Emri i stërvitjes së lirë (V231d): nga muskujt e ushtrimeve, si temë që ekrani e thotë në gjuhën e app-it.

const curl = { primary: ['biceps_brachii'], sets: 3 }
const raise = { primary: ['deltoid_lateral'], sets: 3 }
const bench = { primary: ['pectoralis_major_sternocostal', 'triceps_brachii'], sets: 4 }
const row = { primary: ['latissimus_dorsi'], sets: 3 }
const squat = { primary: ['rectus_femoris'], sets: 3 }

describe('emri i stërvitjes së lirë', () => {
  it('muskujt me më shumë sete të parët; të barabartët sipas radhës së bërë', () => {
    expect(freeThemes(freeName([curl, raise]))).toEqual(['arms', 'shoulders'])
    expect(freeThemes(freeName([raise, curl, { ...curl, sets: 2 }]))).toEqual(['arms', 'shoulders'])
    expect(freeThemes(freeName([raise, bench]))).toEqual(['chest', 'shoulders'])
  })

  it('më shumë se tre pjesë të trupit janë gjithë trupi', () => {
    expect(freeThemes(freeName([bench, row, squat]))).toEqual(['chest', 'back', 'legs'])
    expect(freeThemes(freeName([bench, row, squat, curl]))).toEqual(['full'])
  })

  it('pa muskuj të njohur emri mbetet i përgjithshëm', () => {
    expect(freeThemes(freeName([]))).toEqual([])
    expect(freeThemes(freeName([{ primary: ['panjohur'], sets: 3 }]))).toEqual([])
  })

  it('një emër i shkruar nuk merret për emër muskujsh', () => {
    expect(freeThemes('Gjoks, triceps, pulpa')).toBeNull()
    expect(freeThemes('free: arms')).toBeNull()
    expect(freeThemes('')).toBeNull()
    expect(freeThemes(null)).toBeNull()
  })

  it('nga setet e seancës: pa ngrohjet, sipas orës', () => {
    const primary = new Map([
      ['curl', curl.primary],
      ['raise', raise.primary],
    ])
    const set = (exerciseId: string, minute: number, isWarmup = false) => ({ exerciseId, loggedAt: `2026-12-22T17:${minute}:00.000Z`, isWarmup })
    expect(freeThemes(freeNameOf([set('curl', 20), set('raise', 10), set('curl', 21), set('raise', 11, true)], primary))).toEqual(['arms', 'shoulders'])
  })
})
