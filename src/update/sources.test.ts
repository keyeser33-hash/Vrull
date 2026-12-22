import { createGithubReleases } from './github-releases'
import { createReleaseSources, type ReleaseSource } from './sources'
import { createUpdater, type CachedCheck } from './updater'

const SHA = 'a'.repeat(64)
const release = (version: string, note = 'x') => ({
  version,
  apk: `TrainingHub-${version}.apk`,
  sha256: SHA,
  bytes: 1,
  notes: [note],
  publishedAt: '2026-12-22T10:00:00Z',
})

function source(name: string, latest: () => Promise<unknown>) {
  return { latest: vi.fn(latest), downloadUrl: vi.fn(async (apk: string) => `https://${name}/${apk}`) } satisfies ReleaseSource
}
const gives = (value: unknown) => async () => value
const fails = (message: string) => async () => {
  throw new Error(message)
}
const hangs = () => new Promise<unknown>(() => {})

function sources(github: ReleaseSource, supabase: ReleaseSource, ready = true, timeoutMs?: number) {
  return createReleaseSources({ github, supabase, supabaseReady: () => ready, currentVersion: '0.8.0', timeoutMs })
}

describe('burimet e versionit: GitHub dhe Supabase', () => {
  afterEach(() => vi.useRealTimers())

  it('fiton versioni më i ri (si numra) dhe lidhja vjen nga burimi i tij', async () => {
    const github = source('github', gives(release('0.9.0')))
    const supabase = source('supabase', gives(release('0.10.0')))
    const merged = sources(github, supabase)
    expect(await merged.latest()).toEqual(release('0.10.0'))
    expect(await merged.downloadUrl('TrainingHub-0.10.0.apk')).toBe('https://supabase/TrainingHub-0.10.0.apk')
  })

  it('me version të njëjtë fiton GitHub-i', async () => {
    const merged = sources(source('github', gives(release('0.54.1', 'github'))), source('supabase', gives(release('0.54.1', 'supabase'))))
    expect(await merged.latest()).toMatchObject({ notes: ['github'] })
    expect(await merged.downloadUrl('TrainingHub-0.54.1.apk')).toBe('https://github/TrainingHub-0.54.1.apk')
  })

  it('pa sesion Supabase-i nuk pyetet', async () => {
    const supabase = source('supabase', gives(release('9.0.0')))
    const merged = sources(source('github', gives(release('0.54.1'))), supabase, false)
    expect(await merged.latest()).toMatchObject({ version: '0.54.1' })
    expect(supabase.latest).not.toHaveBeenCalled()
  })

  it('një burim që dështon ose jep diçka të pavlefshme nuk pengon tjetrin', async () => {
    expect(await sources(source('github', fails('403')), source('supabase', gives(release('0.54.1')))).latest()).toMatchObject({ version: '0.54.1' })
    expect(await sources(source('github', gives(release('0.54.1'))), source('supabase', gives({ version: '9.0.0' }))).latest()).toMatchObject({ version: '0.54.1' })
  })

  it('kur GitHub-i dështon dhe Supabase-i nuk ka më të re, hidhet gabimi, jo "i fundit"', async () => {
    await expect(sources(source('github', fails('403')), source('supabase', gives(release('0.8.0')))).latest()).rejects.toThrow('403')
    await expect(sources(source('github', fails('403')), source('supabase', gives(null))).latest()).rejects.toThrow('403')
    expect(await sources(source('github', gives(null)), source('supabase', gives(release('0.8.0')))).latest()).toEqual(release('0.8.0'))
  })

  it('kur dështojnë të gjithë hidhet gabimi; kur të gjithë thonë "asgjë", null', async () => {
    await expect(sources(source('github', fails('403')), source('supabase', fails('540'))).latest()).rejects.toThrow('403')
    await expect(sources(source('github', fails('403')), source('supabase', fails('540')), false).latest()).rejects.toThrow('403')
    expect(await sources(source('github', gives(null)), source('supabase', gives(null))).latest()).toBeNull()
  })

  it('një burim i varur pritet deri në 10 s dhe nuk e mban tjetrin', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const done = vi.fn()
    void sources(source('github', gives(release('0.54.1'))), source('supabase', hangs)).latest().then(done)
    await vi.advanceTimersByTimeAsync(9_999)
    expect(done).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(done).toHaveBeenCalledWith(release('0.54.1'))
    expect(vi.getTimerCount()).toBe(0)
  })

  it('kur të dy varen, gabim pas kufirit të kohës', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const failed = expect(sources(source('github', hangs), source('supabase', hangs), true, 500).latest()).rejects.toThrow()
    await vi.advanceTimersByTimeAsync(500)
    await failed
  })

  it('Supabase i ndalur: përditësuesi arrin te shkarkimi me lidhjen e GitHub-it', async () => {
    const url = 'https://github.com/keyeser33-hash/Vrull/releases/download/v0.54.1/TrainingHub-0.54.1.apk'
    const github = createGithubReleases({
      currentVersion: '0.54.0',
      fetch: async () => ({
        ok: true,
        status: 200,
        json: async () => ({
          tag_name: 'v0.54.1',
          published_at: '2026-12-22T10:00:00Z',
          body: '- Pa server',
          assets: [{ name: 'TrainingHub-0.54.1.apk', state: 'uploaded', size: 10, digest: `sha256:${SHA}`, browser_download_url: url }],
        }),
      }),
    })
    const supabase = source('supabase', fails('Project paused'))
    const merged = sources(github, supabase)
    const download = vi.fn(async () => '/cache/update.apk')
    const install = vi.fn(async () => {})
    let cached: CachedCheck | null = null
    const updater = createUpdater({
      currentVersion: '0.53.2',
      online: () => true,
      latest: merged.latest,
      downloadUrl: merged.downloadUrl,
      canInstall: async () => true,
      openInstallSettings: async () => {},
      download,
      install,
      now: () => Date.parse('2026-12-22T12:00:00Z'),
      cache: { get: () => cached, set: (value) => (cached = value) },
    })
    await updater.check()
    expect(updater.getState()).toMatchObject({ status: 'available', release: { version: '0.54.1', notes: ['Pa server'] } })
    await updater.update()
    expect(download).toHaveBeenCalledWith(url, SHA, expect.any(Function))
    expect(install).toHaveBeenCalledWith('/cache/update.apk', SHA)
    expect(supabase.downloadUrl).not.toHaveBeenCalled()
  })
})
