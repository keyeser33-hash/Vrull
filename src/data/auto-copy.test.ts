import { type AutoCopySetting, type CopyFiles, copyName, type CopyState, createAutoCopy, staleCopies } from './auto-copy'
import { createDatabase } from './db'
import { buildExport, type ExportFile } from './export'
import { parseExport, restoreExport } from './restore'
import { createLocalStore } from './store'
import { USER_TABLES } from './tables'

// Kopja automatike (V165): emri i ditës, emri rezervë, mbajtja, sigurimi kundër boshatisjes, thirrjet njëkohësisht.
const USER = '11111111-1111-4111-8111-111111111111'
const OTHER = '22222222-2222-4222-8222-222222222222'
const NOW = new Date(2026, 11, 22, 18, 42)

function exportWith(rows: number, userId: string | null = USER, onboarded = true): ExportFile {
  const tables = Object.fromEntries(USER_TABLES.map((table) => [table, []])) as unknown as ExportFile['tables']
  tables.user_settings = [{ id: 'settings', onboarded_at: onboarded ? '2026-12-01T08:00:00.000Z' : null } as never]
  tables.diary_entries = Array.from({ length: rows - 1 }, (_, index) => ({ id: `d${index}` }) as never)
  return { app: 'Vrull', version: '0.1.0', exported_at: NOW.toISOString(), user_id: userId, tables }
}

function setup({ rows = 10, onboarded = true, userId = USER as string | null, supported = true } = {}) {
  const disk = new Map<string, string>()
  const locked = new Set<string>()
  const state = { now: NOW, rows, userId, off: false, last: null as CopyState | null, writeError: null as Error | null, removeError: false }
  const files: CopyFiles = {
    supported: async () => supported,
    list: async () => [...disk.keys()],
    write: vi.fn(async (name: string, data: string) => {
      if (state.writeError) throw state.writeError
      if (locked.has(name)) throw new Error('EACCES: permission denied')
      disk.set(name, data)
    }),
    remove: vi.fn(async (name: string) => {
      if (state.removeError) throw new Error('nuk fshihet')
      disk.delete(name)
    }),
  }
  const build = vi.fn(async () => exportWith(state.rows, state.userId, onboarded))
  const autoCopy = createAutoCopy({
    files,
    build,
    now: () => state.now,
    userId: () => state.userId,
    setting: async (): Promise<AutoCopySetting> => ({ off: state.off, last: state.last }),
    remember: async (next) => void (state.last = next),
  })
  return { autoCopy, files, build, disk, locked, state }
}

/** Emri i një kopjeje; ora e parazgjedhur është ajo e `NOW`. */
const day = (date: string, time = '1842') => `vrull-kopja-${date}-${time}.json`

describe('emri i kopjes', () => {
  it('data dhe ora janë lokale', () => {
    expect(copyName(new Date(2026, 0, 5, 0, 7))).toBe('vrull-kopja-2026-01-05-0007.json')
    expect(copyName(new Date(2026, 0, 5, 0, 7, 9), true)).toBe('vrull-kopja-2026-01-05-000709.json')
  })
})

describe('shkrimi', () => {
  it('shkruan skedarin e ditës pa indentim; kopja e radhës e zëvendëson; gjendja ruhet', async () => {
    const { autoCopy, disk, state } = setup()
    await expect(autoCopy.copy()).resolves.toBe('saved')
    expect([...disk.keys()]).toEqual([day('2026-12-22')])
    expect(disk.get(day('2026-12-22'))).not.toContain('\n')
    expect(state.last).toEqual({ at: NOW.toISOString(), name: day('2026-12-22'), names: [day('2026-12-22')], rows: 10, userId: USER })
    state.rows = 12
    state.now = new Date(2026, 11, 22, 20, 5)
    await autoCopy.copy()
    expect([...disk.keys()]).toEqual([day('2026-12-22', '2005')])
    expect(state.last?.rows).toBe(12)
  })

  it('një shkrim i ndërprerë (app-i u vra) nuk e prek kopjen e mirë; gjysma fshihet pas kopjes së radhës', async () => {
    const { autoCopy, files, disk, state } = setup()
    await autoCopy.copy()
    const good = disk.get(day('2026-12-22'))
    vi.mocked(files.write).mockImplementationOnce((name) => {
      disk.set(name, '{"app":"Vru')
      return new Promise(() => {})
    })
    state.now = new Date(2026, 11, 22, 20, 5)
    void autoCopy.copy()
    await vi.waitFor(() => expect(disk.size).toBe(2))
    expect(disk.get(day('2026-12-22'))).toBe(good)
    // Nisja tjetër e app-it, me të njëjtin disk dhe gjendje.
    const next = setup()
    for (const [name, text] of disk) next.disk.set(name, text)
    Object.assign(next.state, { last: state.last, now: new Date(2026, 11, 22, 21, 0) })
    await expect(next.autoCopy.copy()).resolves.toBe('saved')
    expect([...next.disk.keys()]).toEqual([day('2026-12-22', '2100')])
  })

  it('gjysma e një dite tjetër fshihet njësoj, dhe nuk e zë vendin e një kopjeje të mirë', async () => {
    const { autoCopy, files, disk, state } = setup()
    state.now = new Date(2026, 10, 29, 9, 0)
    await autoCopy.copy()
    vi.mocked(files.write).mockImplementationOnce((name) => {
      disk.set(name, '{"app":"Vru')
      return new Promise(() => {})
    })
    state.now = new Date(2026, 10, 30, 21, 0)
    void autoCopy.copy()
    await vi.waitFor(() => expect(disk.size).toBe(2))
    const next = setup()
    for (const [name, text] of disk) next.disk.set(name, text)
    next.state.last = state.last
    for (let index = 1; index <= 9; index++) {
      next.state.now = new Date(2026, 11, index, 9, 0)
      await next.autoCopy.copy()
      expect(next.disk.has(day('2026-11-30', '2100'))).toBe(false)
    }
    // Kopja e fundit e mirë e nëntorit mbetet kopja e atij muaji.
    expect(next.disk.has(day('2026-11-29', '0900'))).toBe(true)
    expect(next.state.last).not.toHaveProperty('pending')
  })

  it('një emër që nuk shkruhet dot: provohet një herë me sekondat', async () => {
    const { autoCopy, files, disk, locked, state } = setup()
    locked.add(day('2026-12-22'))
    await expect(autoCopy.copy()).resolves.toBe('saved')
    expect([...disk.keys()]).toEqual([day('2026-12-22', '184200')])
    expect(state.last?.name).toBe(day('2026-12-22', '184200'))
    expect(files.write).toHaveBeenCalledTimes(2)
  })

  it('dështimi ruhet, nuk hidhet, dhe mban kopjen e fundit; suksesi i radhës e pastron', async () => {
    const { autoCopy, state } = setup()
    await autoCopy.copy()
    state.writeError = new Error('write failed: ENOSPC (No space left on device)')
    state.now = new Date(2026, 11, 23, 9, 0)
    await expect(autoCopy.copy()).resolves.toBe('failed')
    expect(state.last).toEqual({ at: NOW.toISOString(), name: day('2026-12-22'), names: [day('2026-12-22')], rows: 10, userId: USER, failedAt: state.now.toISOString(), reason: 'space' })
    state.writeError = null
    await autoCopy.copy()
    expect(state.last).not.toHaveProperty('failedAt')
    expect(state.last).not.toHaveProperty('reason')
  })

  it('leja e refuzuar dhe gabimi i panjohur kanë arsyen e vet; leximi që dështon njësoj', async () => {
    const { autoCopy, build, state } = setup()
    state.writeError = new Error('EACCES')
    await autoCopy.copy()
    expect(state.last).toEqual({ userId: USER, failedAt: NOW.toISOString(), reason: 'access' })
    expect(state.last).not.toHaveProperty('at')
    build.mockRejectedValueOnce(new Error('DatabaseClosedError'))
    await expect(autoCopy.copy()).resolves.toBe('failed')
    expect(state.last?.reason).toBe('unknown')
  })

  it('pa përdorues, pa hapat e parë ose pa mbështetje nuk shkruhet asgjë', async () => {
    for (const options of [{ userId: null }, { onboarded: false }, { supported: false }]) {
      const { autoCopy, files, state } = setup(options)
      await expect(autoCopy.copy({ manual: true })).resolves.toBe('skipped')
      expect(files.write).not.toHaveBeenCalled()
      expect(state.last).toBeNull()
    }
  })

  it('çelësi i fikur ndal kopjen e vetvetishme, jo atë që kërkohet me dorë', async () => {
    const { autoCopy, build, disk, state } = setup()
    state.off = true
    await expect(autoCopy.copy()).resolves.toBe('skipped')
    expect(build).not.toHaveBeenCalled()
    await expect(autoCopy.copy({ manual: true })).resolves.toBe('saved')
    expect(disk.size).toBe(1)
  })
})

describe('thirrjet njëkohësisht', () => {
  it('para leximit bëhen një shkrim', async () => {
    const { autoCopy, build, files } = setup()
    const results = await Promise.all([autoCopy.copy(), autoCopy.copy(), autoCopy.copy({ manual: true })])
    expect(results).toEqual(['saved', 'saved', 'saved'])
    expect(build).toHaveBeenCalledOnce()
    expect(files.write).toHaveBeenCalledOnce()
  })

  it('me çelësin fikur, thirrja me dorë që vjen bashkë me të vetvetishmen shkruan', async () => {
    const { autoCopy, files, state } = setup()
    state.off = true
    await Promise.all([autoCopy.copy(), autoCopy.copy({ manual: true })])
    expect(files.write).toHaveBeenCalledOnce()
  })

  it('pas nisjes së leximit bëhet një shkrim tjetër, vetëm një', async () => {
    const { autoCopy, build, files } = setup()
    let release!: () => void
    build.mockImplementationOnce(() => new Promise((resolve) => (release = () => resolve(exportWith(10)))))
    const first = autoCopy.copy()
    await vi.waitFor(() => expect(build).toHaveBeenCalled())
    const second = autoCopy.copy()
    const third = autoCopy.copy()
    expect(files.write).not.toHaveBeenCalled()
    release()
    await Promise.all([first, second, third])
    expect(build).toHaveBeenCalledTimes(2)
    expect(files.write).toHaveBeenCalledTimes(2)
  })
})

describe('mbajtja', () => {
  const december = Array.from({ length: 12 }, (_, index) => day(`2026-12-${String(index + 1).padStart(2, '0')}`))

  it('7 ditët e fundit me kopje dhe kopja e fundit e çdo muaji të mëparshëm', () => {
    const names = [...december, day('2026-11-03'), day('2026-11-28'), day('2026-09-15'), day('2026-09-01')]
    expect(staleCopies(names, '2026-12-12').sort()).toEqual([day('2026-09-01'), day('2026-11-03'), ...december.slice(0, 5)])
  })

  it('jo më shumë se 12 muaj të mëparshëm', () => {
    const months = Array.from({ length: 15 }, (_, index) => day(`${2025 + Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}-10`))
    const current = Array.from({ length: 7 }, (_, index) => day(`2026-04-0${index + 1}`))
    expect(staleCopies([...months, ...current], '2026-04-07').sort()).toEqual(months.slice(0, 3))
  })

  it('pas një pushimi të gjatë ditët e fundit me kopje mbeten', () => {
    expect(staleCopies([day('2026-12-01'), day('2026-12-02')], '2026-12-22')).toEqual([])
  })

  it('emrat që nuk janë tanët nuk preken; skedarët e së njëjtës ditë mbahen bashkë', () => {
    const foreign = ['pushime.json', 'vrull-2026-01-01.json', 'vrull-kopja-2026-01-01.json', 'vrull-kopja-2026-01-01-0900.json.bak', 'vrull-kopja-2026-1-1-0900.json']
    const same = [day('2026-11-30'), day('2026-11-30', '2210')]
    expect(staleCopies([...foreign, ...same, day('2026-11-02'), ...december.slice(0, 7)], '2026-12-07')).toEqual([day('2026-11-02')])
  })

  const old = ['2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17'].map((date) => day(date))

  it('fshihet vetëm pas një shkrimi të suksesshëm; gabimi i fshirjes nuk e dështon kopjen', async () => {
    const { autoCopy, files, disk, state } = setup()
    for (const name of old) disk.set(name, '{}')
    state.last = { userId: USER, names: old }
    state.writeError = new Error('EACCES')
    await autoCopy.copy()
    expect(files.remove).not.toHaveBeenCalled()
    state.writeError = null
    state.removeError = true
    await expect(autoCopy.copy()).resolves.toBe('saved')
    expect(files.remove).toHaveBeenCalled()
    state.removeError = false
    await autoCopy.copy()
    expect(disk.size).toBe(7)
  })

  it('fshihen vetëm kopjet që shkroi kjo llogari në këtë instalim: ato të një llogarie tjetër mbeten', async () => {
    const { autoCopy, disk, state } = setup()
    for (const name of old) disk.set(name, 'e llogarisë tjetër')
    for (let index = 0; index < 10; index++) {
      state.now = new Date(2026, 11, 22 + index, 9, 0)
      await autoCopy.copy()
    }
    expect(old.every((name) => disk.get(name) === 'e llogarisë tjetër')).toBe(true)
    expect(disk.size).toBe(old.length + 7)
    // Emrat e fshirë nuk mbeten te gjendja (vetëm ata të shkrimit të fundit), që ajo të mos rritet pa fund.
    expect(state.last?.names?.length).toBeLessThanOrEqual(8)
  })
})

describe('sigurimi kundër boshatisjes', () => {
  const old = Array.from({ length: 8 }, (_, index) => day(`2026-12-1${index}`))

  it('kopja e madhe para boshatisjes mbetet, edhe pas shumë ditësh, derisa rreshtat të kthehen', async () => {
    const { autoCopy, disk, state } = setup({ rows: 100 })
    await autoCopy.copy()
    const good = disk.get(day('2026-12-22'))
    state.rows = 10
    for (let index = 1; index <= 20; index++) {
      state.now = new Date(2026, 11, 22 + index, 9, 0)
      await expect(autoCopy.copy()).resolves.toBe('saved')
    }
    expect(disk.get(day('2026-12-22'))).toBe(good)
    expect(state.last?.guard).toEqual({ name: day('2026-12-22'), rows: 100 })
    // 7 ditët e fundit, kopja e fundit e dhjetorit dhe ajo e mbajtur.
    expect(disk.size).toBe(9)
    state.rows = 60
    state.now = new Date(2027, 0, 12, 9, 0)
    await autoCopy.copy()
    expect(state.last).not.toHaveProperty('guard')
    expect(disk.has(day('2026-12-22'))).toBe(false)
  })

  it('kopja e madhe e së njëjtës ditë nuk fshihet nga shkrimet e mëvonshme të ditës', async () => {
    const { autoCopy, disk, state } = setup({ rows: 100 })
    await autoCopy.copy()
    const good = disk.get(day('2026-12-22'))
    state.rows = 3
    state.now = new Date(2026, 11, 22, 19, 0)
    await autoCopy.copy()
    state.rows = 4
    state.now = new Date(2026, 11, 22, 20, 5)
    await autoCopy.copy()
    expect(disk.get(day('2026-12-22'))).toBe(good)
    expect([...disk.keys()].sort()).toEqual([day('2026-12-22'), day('2026-12-22', '2005')])
    state.now = new Date(2026, 11, 23, 9, 0)
    await autoCopy.copy()
    expect(disk.has(day('2026-12-23', '0900'))).toBe(true)
  })

  it('një skedar i ditës që gjendja nuk e njeh (instalim ose llogari tjetër, telefon i pastruar) nuk mbishkruhet', async () => {
    for (const last of [null, { at: NOW.toISOString(), name: day('2026-12-22'), rows: 5, userId: OTHER }]) {
      const { autoCopy, disk, state } = setup({ rows: 3 })
      disk.set(day('2026-12-22'), 'e vjetra')
      state.last = last
      await autoCopy.copy()
      state.now = new Date(2026, 11, 22, 20, 5)
      await autoCopy.copy()
      expect(disk.get(day('2026-12-22'))).toBe('e vjetra')
      expect([...disk.keys()].sort()).toEqual([day('2026-12-22'), day('2026-12-22', '2005')])
    }
  })

  it('nuk vlen për 50 rreshta ose më pak, as për një përdorues tjetër', async () => {
    for (const last of [{ rows: 50, userId: USER }, { rows: 500, userId: OTHER }]) {
      const { autoCopy, disk, state } = setup({ rows: 10 })
      for (const name of old) disk.set(name, '{}')
      state.last = { at: '2026-12-17T10:00:00.000Z', name: old[7], names: old, ...last }
      await expect(autoCopy.copy()).resolves.toBe('saved')
      expect(state.last).not.toHaveProperty('guard')
      expect(state.last?.userId).toBe(USER)
    }
  })
})

it('round-trip: eksporti → skedari → parseExport → restoreExport', async () => {
  const now = () => new Date('2026-12-22T17:42:00.000Z')
  const source = createDatabase(`copy-src-${crypto.randomUUID()}`)
  const store = createLocalStore(source, { userId: () => USER, now })
  await store.put('user_settings', { onboarded_at: '2026-12-01T08:00:00.000Z' })
  await store.put('body_measurements', { date: '2026-12-22', weight_kg: 80 })
  const disk = new Map<string, string>()
  const autoCopy = createAutoCopy({
    files: { supported: async () => true, list: async () => [...disk.keys()], write: async (name, data) => void disk.set(name, data), remove: async () => {} },
    build: () => buildExport(source, { version: __APP_VERSION__, userId: USER, now }),
    now,
    userId: () => USER,
    setting: async () => ({ off: false, last: null }),
    remember: async () => {},
  })
  await autoCopy.copy()
  const parsed = parseExport([...disk.values()][0])
  if (!parsed.ok) throw new Error(parsed.problem)
  const target = createDatabase(`copy-dst-${crypto.randomUUID()}`)
  await expect(restoreExport(target, parsed.file, { userId: USER, now })).resolves.toEqual({ added: 2, updated: 0, skipped: 0 })
  expect(await target.body_measurements.toArray()).toMatchObject([{ date: '2026-12-22', weight_kg: 80 }])
})
