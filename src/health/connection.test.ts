import type { CardioEntry, CardioKind } from '@/data/cardio'
import {
  connectHealth,
  exerciseFromCardio,
  exerciseFromSession,
  healthState,
  readHealth,
  removeExerciseFromHealth,
  SESSION_MAX_HOURS,
  writeCardioToHealth,
  writeSessionToHealth,
} from './connection'
import { HEALTH_CONSENT_KEY } from './consent'
import { createFakeHealth } from './fake-plugin'
import type { HealthPermissions } from './plugin'

// Lidhja me Health Connect (V125, V126): gjendja sipas statusit dhe lejeve, kërkesa e lejeve, stërvitjet si
// ExerciseSession dhe shkrimi që nuk bën asgjë pa lejen e shkrimit ose në web, e kurrë nuk hedh gabim.

const none: HealthPermissions = { steps: false, sleep: false, restingHeartRate: false, writeExercise: false }
const all: HealthPermissions = { steps: true, sleep: true, restingHeartRate: true, writeExercise: true }
const onlyWrite: HealthPermissions = { ...none, writeExercise: true }

const session = { id: 'seanca-1', startedAt: '2026-12-07T17:00:00.000Z', endedAt: '2026-12-07T17:55:00.000Z' }
const cardio = (kind: CardioKind, minutes = 30): CardioEntry => ({
  id: `kardio-${kind}`,
  date: '2026-12-07',
  kind,
  minutes,
  distanceKm: null,
  intensity: 'moderate',
  loggedAt: '2026-12-07T08:30:00.000Z',
})

const USER = 'u-1'

// Përdoruesi USER e ka shtypur "Lidhe" në këtë telefon.
beforeEach(() => {
  window.localStorage.setItem(HEALTH_CONSENT_KEY, USER)
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
})
afterEach(() => {
  window.localStorage.removeItem(HEALTH_CONSENT_KEY)
  vi.restoreAllMocks()
})

describe('gjendja', () => {
  it('në web (pa plugin native) nuk lidhet', async () => {
    expect(await healthState(null, USER)).toBe('unsupported')
    expect(await readHealth(null, USER)).toEqual({ state: 'unsupported', permissions: none })
  })

  it('pa Health Connect: Android i vjetër, mungon, duhet përditësuar; lejet nuk lexohen', async () => {
    for (const status of ['unsupported', 'not_installed', 'update_required'] as const) {
      const plugin = createFakeHealth({ status, granted: all })
      const permissions = vi.spyOn(plugin, 'permissions')
      expect(await readHealth(plugin, USER)).toEqual({ state: status, permissions: none })
      expect(permissions).not.toHaveBeenCalled()
    }
  })

  it('me Health Connect: pa leje "off", disa "partial", të katërta "on"', async () => {
    expect(await healthState(createFakeHealth({ granted: none }), USER)).toBe('off')
    expect(await healthState(createFakeHealth({ granted: { ...none, steps: true } }), USER)).toBe('partial')
    expect(await healthState(createFakeHealth({ granted: onlyWrite }), USER)).toBe('partial')
    expect(await healthState(createFakeHealth({ granted: all }), USER)).toBe('on')
    expect((await readHealth(createFakeHealth({ granted: onlyWrite }), USER)).permissions).toEqual(onlyWrite)
  })

  it('plugin-i që hedh gabim (APK pa plugin-in, ose Health Connect që s\'përgjigjet) jep "unsupported" ose "off"', async () => {
    const broken = createFakeHealth()
    vi.spyOn(broken, 'status').mockRejectedValue(new Error('not implemented'))
    expect(await healthState(broken, USER)).toBe('unsupported')
    const noPermissions = createFakeHealth({ granted: all })
    vi.spyOn(noPermissions, 'permissions').mockRejectedValue(new Error('remote'))
    expect(await readHealth(noPermissions, USER)).toEqual({ state: 'off', permissions: none })
  })
})

describe('lidhja', () => {
  it('"Lidhe" kërkon lejet dhe kthen gjendjen pas dialogut', async () => {
    const plugin = createFakeHealth()
    expect(await connectHealth(plugin, USER)).toEqual({ state: 'on', permissions: all })
    expect(await connectHealth(createFakeHealth({ onRequest: { ...none, steps: true, sleep: true } }), USER)).toMatchObject({ state: 'partial' })
  })

  it('dialogu i mbyllur pa leje (ose Android që nuk e tregon më pas dy refuzimeve) mbetet "off"', async () => {
    expect(await connectHealth(createFakeHealth({ onRequest: null }), USER)).toEqual({ state: 'off', permissions: none })
  })

  it('pa Health Connect nuk kërkon leje; në web as nuk provon', async () => {
    const plugin = createFakeHealth({ status: 'not_installed' })
    const request = vi.spyOn(plugin, 'requestPermissions')
    expect(await connectHealth(plugin, USER)).toMatchObject({ state: 'not_installed' })
    expect(request).not.toHaveBeenCalled()
    expect(await connectHealth(null, USER)).toMatchObject({ state: 'unsupported' })
  })

  it('kërkesa që hedh gabim kthen gjendjen e lexuar sërish', async () => {
    const plugin = createFakeHealth({ granted: onlyWrite })
    vi.spyOn(plugin, 'requestPermissions').mockRejectedValue(new Error('activity'))
    expect(await connectHealth(plugin, USER)).toEqual({ state: 'partial', permissions: onlyWrite })
  })
})

describe('pëlqimi për çdo llogari', () => {
  it('lejet e sistemit janë dhënë, por përdoruesi tjetër nuk e ka shtypur "Lidhe": gjendja "off", pa leje', async () => {
    const plugin = createFakeHealth({ granted: all })
    expect(await readHealth(plugin, 'u-2')).toEqual({ state: 'off', permissions: none })
    expect(await readHealth(plugin, null)).toEqual({ state: 'off', permissions: none })
    window.localStorage.removeItem(HEALTH_CONSENT_KEY)
    expect(await readHealth(plugin, USER)).toEqual({ state: 'off', permissions: none })
  })

  it('"Lidhe" e përdoruesit të ri shënon pëlqimin e tij; i pari e humbet', async () => {
    const plugin = createFakeHealth({ granted: all })
    expect(await connectHealth(plugin, 'u-2')).toEqual({ state: 'on', permissions: all })
    expect(window.localStorage.getItem(HEALTH_CONSENT_KEY)).toBe('u-2')
    expect(await readHealth(plugin, 'u-2')).toMatchObject({ state: 'on' })
    expect(await readHealth(plugin, USER)).toMatchObject({ state: 'off' })
  })

  it('pa përdorues "Lidhe" nuk kërkon asgjë', async () => {
    const plugin = createFakeHealth()
    const request = vi.spyOn(plugin, 'requestPermissions')
    expect(await connectHealth(plugin, null)).toEqual({ state: 'off', permissions: none })
    expect(request).not.toHaveBeenCalled()
  })

  it('shkrimi dhe fshirja nuk bëhen për një përdorues pa pëlqim', async () => {
    const plugin = createFakeHealth({ granted: all })
    const write = vi.spyOn(plugin, 'writeExercise')
    const remove = vi.spyOn(plugin, 'deleteExercise')
    expect(await writeSessionToHealth(plugin, 'u-2', session, 'Dita')).toBe(false)
    expect(await writeCardioToHealth(plugin, 'u-2', cardio('run'))).toBe(false)
    expect(await removeExerciseFromHealth(plugin, 'u-2', 'kardio-run')).toBe(false)
    expect(write).not.toHaveBeenCalled()
    expect(remove).not.toHaveBeenCalled()
  })
})

describe('stërvitja si ExerciseSession', () => {
  it('seanca: forcë, me emrin e ditës, fillimin dhe mbarimin; id-ja e seancës është clientRecordId', () => {
    expect(exerciseFromSession(session, 'Gjoks, triceps, pulpa')).toEqual({
      id: 'seanca-1',
      type: 'strength',
      title: 'Gjoks, triceps, pulpa',
      start: '2026-12-07T17:00:00.000Z',
      end: '2026-12-07T17:55:00.000Z',
    })
  })

  it('pa kohëzgjatje të matur nuk shkruhet: pa fillim, mbarim para fillimit, nën një minutë ("E bëra"), mbi kufirin ("dje bëra")', () => {
    expect(exerciseFromSession({ ...session, startedAt: null }, 'Dita')).toBeNull()
    expect(exerciseFromSession({ ...session, endedAt: null }, 'Dita')).toBeNull()
    expect(exerciseFromSession({ ...session, endedAt: '2026-12-07T16:00:00.000Z' }, 'Dita')).toBeNull()
    expect(exerciseFromSession({ ...session, endedAt: session.startedAt }, 'Dita')).toBeNull()
    expect(exerciseFromSession({ ...session, endedAt: '2026-12-07T17:00:30.000Z' }, 'Dita')).toBeNull()
    expect(exerciseFromSession({ ...session, startedAt: '2026-12-06T11:00:00.000Z' }, 'Dita')).toBeNull()
    expect(exerciseFromSession({ ...session, startedAt: 'jo datë' }, 'Dita')).toBeNull()
    const longest = new Date(Date.parse(session.endedAt) - SESSION_MAX_HOURS * 3_600_000).toISOString()
    expect(exerciseFromSession({ ...session, startedAt: longest }, 'Dita')?.start).toBe(longest)
  })

  it('kardio: lloji sipas V112, mbaron në orën e shënimit dhe zgjat minutat', () => {
    const types = Object.fromEntries(
      (['walk', 'run', 'cycle', 'elliptical', 'row', 'swim', 'stairs', 'jump_rope', 'hike', 'other'] as const).map((kind) => [kind, exerciseFromCardio(cardio(kind))?.type]),
    )
    expect(types).toEqual({
      walk: 'walking',
      run: 'running',
      cycle: 'biking',
      elliptical: 'elliptical',
      row: 'rowing',
      swim: 'swimming',
      stairs: 'stairs',
      jump_rope: 'jump_rope',
      hike: 'hiking',
      other: 'other',
    })
    expect(exerciseFromCardio(cardio('run', 45), 'Vrapim')).toEqual({
      id: 'kardio-run',
      type: 'running',
      title: 'Vrapim',
      start: '2026-12-07T07:45:00.000Z',
      end: '2026-12-07T08:30:00.000Z',
    })
    expect(exerciseFromCardio({ ...cardio('walk'), loggedAt: 'jo datë' })).toBeNull()
  })
})

describe('shkrimi', () => {
  it('me lejen e shkrimit shkruan seancën dhe kardion; e njëjta id e përditëson', async () => {
    const plugin = createFakeHealth({ granted: onlyWrite })
    expect(await writeSessionToHealth(plugin, USER, session, 'Shpinë, biceps')).toBe(true)
    expect(await writeCardioToHealth(plugin, USER, cardio('walk'), 'Ecje')).toBe(true)
    expect(await writeSessionToHealth(plugin, USER, { ...session, endedAt: '2026-12-07T18:10:00.000Z' }, 'Shpinë, biceps')).toBe(true)
    expect(plugin.state.written.map((item) => [item.id, item.type, item.end])).toEqual([
      ['kardio-walk', 'walking', '2026-12-07T08:30:00.000Z'],
      ['seanca-1', 'strength', '2026-12-07T18:10:00.000Z'],
    ])
  })

  it('pa lejen e shkrimit, pa Health Connect ose në web nuk bën asgjë', async () => {
    const noWrite = createFakeHealth({ granted: { ...all, writeExercise: false } })
    const write = vi.spyOn(noWrite, 'writeExercise')
    expect(await writeSessionToHealth(noWrite, USER, session, 'Dita')).toBe(false)
    expect(await writeCardioToHealth(noWrite, USER, cardio('run'))).toBe(false)
    expect(write).not.toHaveBeenCalled()
    expect(await writeSessionToHealth(createFakeHealth({ status: 'not_installed', granted: all }), USER, session, 'Dita')).toBe(false)
    expect(await writeSessionToHealth(null, USER, session, 'Dita')).toBe(false)
    expect(await writeCardioToHealth(null, USER, cardio('run'))).toBe(false)
  })

  it('një seancë pa kohëzgjatje nuk e thërret plugin-in', async () => {
    const plugin = createFakeHealth({ granted: all })
    const status = vi.spyOn(plugin, 'status')
    expect(await writeSessionToHealth(plugin, USER, { ...session, endedAt: session.startedAt }, 'Dita')).toBe(false)
    expect(status).not.toHaveBeenCalled()
  })

  it('gabimi i plugin-it vetëm regjistrohet: shkrimi kthen false, nuk hedh', async () => {
    const plugin = createFakeHealth({ granted: all })
    vi.spyOn(plugin, 'writeExercise').mockRejectedValue(new Error('SecurityException'))
    await expect(writeSessionToHealth(plugin, USER, session, 'Dita')).resolves.toBe(false)
    const broken = createFakeHealth({ granted: all })
    vi.spyOn(broken, 'status').mockRejectedValue(new Error('remote'))
    await expect(writeCardioToHealth(broken, USER, cardio('swim'))).resolves.toBe(false)
    expect(console.warn).toHaveBeenCalled()
  })
})

describe('fshirja', () => {
  it('fshin ExerciseSession-in me id-në e kardios, me lejen e shkrimit', async () => {
    const plugin = createFakeHealth({ granted: onlyWrite })
    await writeCardioToHealth(plugin, USER, cardio('walk'), 'Ecje')
    expect(await removeExerciseFromHealth(plugin, USER, 'kardio-walk')).toBe(true)
    expect(plugin.state.deleted).toEqual(['kardio-walk'])
    expect(plugin.state.written).toEqual([])
  })

  it('pa lejen e shkrimit, pa Health Connect ose në web nuk bën asgjë', async () => {
    const noWrite = createFakeHealth({ granted: { ...all, writeExercise: false } })
    expect(await removeExerciseFromHealth(noWrite, USER, 'x')).toBe(false)
    expect(await removeExerciseFromHealth(createFakeHealth({ status: 'not_installed', granted: all }), USER, 'x')).toBe(false)
    expect(await removeExerciseFromHealth(null, USER, 'x')).toBe(false)
    expect(noWrite.state.deleted).toEqual([])
  })

  it('gabimi i plugin-it vetëm regjistrohet', async () => {
    const plugin = createFakeHealth({ granted: all })
    vi.spyOn(plugin, 'deleteExercise').mockRejectedValue(new Error('SecurityException'))
    await expect(removeExerciseFromHealth(plugin, USER, 'x')).resolves.toBe(false)
    expect(console.warn).toHaveBeenCalled()
  })
})
