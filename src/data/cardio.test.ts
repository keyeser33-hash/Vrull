import { addCardio, cardioDay, cardioWeek, CARDIO_KINDS, checkCardio, defaultIntensity, hasDistance, removeCardio, updateCardio, weightedMinutes } from './cardio'
import { createDatabase } from './db'
import { createLocalStore } from './store'

// Kardio (V112): shtimi, ndryshimi, fshirja, dita, java me minutat e forta ×2, parazgjedhjet dhe kufijtë.
const USER = '11111111-1111-4111-8111-111111111111'
const at = (date: string, time: string) => new Date(`${date}T${time}:00`)
const newStore = () => createLocalStore(createDatabase(`cardio-${crypto.randomUUID()}`), { userId: () => USER, now: () => at('2026-12-09', '10:00') })

describe('llojet', () => {
  it('distanca vetëm për ecje, vrapim, biçikletë, not, kanotazh dhe ecje në mal', () => {
    const withDistance = CARDIO_KINDS.filter(hasDistance)
    expect(withDistance).toEqual(['walk', 'run', 'cycle', 'row', 'swim', 'hike'])
  })

  it('intensiteti parazgjedhur: vrapim, litar, shkallë të forta; të tjerat mesatare', () => {
    expect(defaultIntensity('run')).toBe('vigorous')
    expect(defaultIntensity('jump_rope')).toBe('vigorous')
    expect(defaultIntensity('stairs')).toBe('vigorous')
    for (const kind of CARDIO_KINDS.filter((item) => !['run', 'jump_rope', 'stairs'].includes(item))) expect(defaultIntensity(kind)).toBe('moderate')
  })
})

describe('kufijtë', () => {
  it('minutat 1–600 të plota', () => {
    expect(checkCardio({ kind: 'walk', minutes: 0, distanceKm: null, intensity: 'moderate' })).toBeNull()
    expect(checkCardio({ kind: 'walk', minutes: 601, distanceKm: null, intensity: 'moderate' })).toBeNull()
    expect(checkCardio({ kind: 'walk', minutes: 30.5, distanceKm: null, intensity: 'moderate' })).toBeNull()
    expect(checkCardio({ kind: 'walk', minutes: 1, distanceKm: null, intensity: 'moderate' })?.minutes).toBe(1)
    expect(checkCardio({ kind: 'walk', minutes: 600, distanceKm: null, intensity: 'moderate' })?.minutes).toBe(600)
  })

  it('distanca 0–300 me dy shifra; hiqet te llojet pa distancë', () => {
    expect(checkCardio({ kind: 'run', minutes: 30, distanceKm: 301, intensity: 'vigorous' })).toBeNull()
    expect(checkCardio({ kind: 'run', minutes: 30, distanceKm: -1, intensity: 'vigorous' })).toBeNull()
    expect(checkCardio({ kind: 'run', minutes: 30, distanceKm: 5.126, intensity: 'vigorous' })?.distanceKm).toBe(5.13)
    expect(checkCardio({ kind: 'elliptical', minutes: 30, distanceKm: 5, intensity: 'moderate' })?.distanceKm).toBeNull()
  })

  it('lloji ose intensiteti i panjohur refuzohet', () => {
    expect(checkCardio({ kind: 'yoga' as never, minutes: 30, distanceKm: null, intensity: 'moderate' })).toBeNull()
    expect(checkCardio({ kind: 'walk', minutes: 30, distanceKm: null, intensity: 'hard' as never })).toBeNull()
  })
})

describe('minutat', () => {
  it('minuta e fortë vlen dy', () => {
    expect(
      weightedMinutes([
        { minutes: 30, intensity: 'moderate' },
        { minutes: 20, intensity: 'vigorous' },
      ]),
    ).toBe(70)
  })
})

describe('shënimet', () => {
  it('shton, ndryshon dhe fshin', async () => {
    const store = newStore()
    const id = await addCardio(store, '2026-12-09', { kind: 'walk', minutes: 30, distanceKm: 2.4, intensity: 'moderate' }, at('2026-12-09', '09:00'))
    expect(await cardioDay(store, '2026-12-09')).toMatchObject([{ id, kind: 'walk', minutes: 30, distanceKm: 2.4, intensity: 'moderate' }])
    expect(await updateCardio(store, id, { kind: 'run', minutes: 45, distanceKm: null, intensity: 'vigorous' })).toBe(true)
    expect(await cardioDay(store, '2026-12-09')).toMatchObject([{ id, kind: 'run', minutes: 45, distanceKm: null, intensity: 'vigorous' }])
    await removeCardio(store, id)
    expect(await cardioDay(store, '2026-12-09')).toEqual([])
  })

  it('një vlerë jashtë kufijve nuk ruhet', async () => {
    const store = newStore()
    await expect(addCardio(store, '2026-12-09', { kind: 'walk', minutes: 0, distanceKm: null, intensity: 'moderate' })).rejects.toThrow()
    const id = await addCardio(store, '2026-12-09', { kind: 'walk', minutes: 30, distanceKm: null, intensity: 'moderate' })
    expect(await updateCardio(store, id, { kind: 'walk', minutes: 700, distanceKm: null, intensity: 'moderate' })).toBe(false)
    expect((await cardioDay(store, '2026-12-09'))[0].minutes).toBe(30)
  })

  it('dita sipas orës së shënimit; java e hënë–e diel me minutat e forta ×2', async () => {
    const store = newStore()
    await addCardio(store, '2026-12-09', { kind: 'cycle', minutes: 20, distanceKm: null, intensity: 'moderate' }, at('2026-12-09', '18:00'))
    await addCardio(store, '2026-12-09', { kind: 'walk', minutes: 10, distanceKm: null, intensity: 'moderate' }, at('2026-12-09', '08:00'))
    expect((await cardioDay(store, '2026-12-09')).map((entry) => entry.kind)).toEqual(['walk', 'cycle'])
    await addCardio(store, '2026-12-13', { kind: 'run', minutes: 30, distanceKm: 5, intensity: 'vigorous' })
    await addCardio(store, '2026-12-06', { kind: 'walk', minutes: 60, distanceKm: null, intensity: 'moderate' })
    await addCardio(store, '2026-12-14', { kind: 'walk', minutes: 60, distanceKm: null, intensity: 'moderate' })
    const week = await cardioWeek(store, '2026-12-07')
    expect(week.entries).toHaveLength(3)
    expect(week.minutes).toBe(60)
    expect(week.weighted).toBe(20 + 10 + 60)
  })

  it('kardio e shënuar të hënën pas mesnate numërohet te java e re, si një stërvitje e mbyllur në të njëjtën orë (V145)', async () => {
    const store = newStore()
    // Dita e ushqimit është ende e diela 6 dhjetor (para ndërrimit 3 orë para zgjimit), por në orën 00:30 kalendari është e hëna.
    await addCardio(store, '2026-12-06', { kind: 'walk', minutes: 40, distanceKm: null, intensity: 'moderate' }, at('2026-12-07', '00:30'))
    // E shënuar të dielën në mbrëmje: mbetet te java e kaluar.
    await addCardio(store, '2026-12-06', { kind: 'walk', minutes: 20, distanceKm: null, intensity: 'moderate' }, at('2026-12-06', '22:00'))
    expect((await cardioWeek(store, '2026-11-30')).minutes).toBe(20)
    expect((await cardioWeek(store, '2026-12-07')).minutes).toBe(40)
    // Shënimi mbetet te dita e ushqimit që e shfaq Sot.
    expect(await cardioDay(store, '2026-12-06')).toHaveLength(2)
  })
})
