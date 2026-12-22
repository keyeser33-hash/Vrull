import { photoTimer, PHOTO_TIMERS } from './photo-timer'

describe('kohëmatësi i fotos (V192)', () => {
  afterEach(() => window.localStorage.clear())

  it('0, 5 ose 10 sekonda; pa zgjedhje menjëherë', () => {
    expect(PHOTO_TIMERS).toEqual([0, 5, 10])
    expect(photoTimer.get()).toBe(0)
  })

  it('zgjedhja mbahet mend në telefon; një vlerë e panjohur nuk vlen', () => {
    photoTimer.set(10)
    expect(photoTimer.get()).toBe(10)
    expect(window.localStorage.getItem('th-photo-timer')).toBe('10')
    window.localStorage.setItem('th-photo-timer', '7')
    expect(photoTimer.get()).toBe(0)
  })
})
