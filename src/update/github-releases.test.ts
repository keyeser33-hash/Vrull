import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import pkg from '../../package.json'
import { createGithubReleases } from './github-releases'
import { createReleaseSources } from './sources'
import { parseRelease } from './updater'

const SHA = '1'.repeat(64)
const URL_054 = 'https://github.com/keyeser33-hash/Vrull/releases/download/v0.54.1/TrainingHub-0.54.1.apk'

const asset = (name: string, extra: Record<string, unknown> = {}) => ({
  name,
  state: 'uploaded',
  size: 37_000_000,
  digest: `sha256:${SHA}`,
  browser_download_url: `https://github.com/keyeser33-hash/Vrull/releases/download/v0.54.1/${name}`,
  ...extra,
})

const body = (extra: Record<string, unknown> = {}) => ({
  tag_name: 'v0.54.1',
  published_at: '2026-12-22T10:00:00Z',
  body: '- App-i hapet pa server\r\n- Kopja automatike\r\n\r\nShkarko TrainingHub-0.54.1.apk në telefon.',
  assets: [asset('TrainingHub-wear-0.54.1.apk', { digest: `sha256:${'2'.repeat(64)}` }), asset('TrainingHub-0.54.1.apk.sha256'), asset('TrainingHub-0.54.1.apk')],
  ...extra,
})

function setup(status = 200, json: unknown = body(), currentVersion = '0.54.1') {
  const fetch = vi.fn(async (_url: string, _init: { headers: Record<string, string> }) => ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => json,
  }))
  return { fetch, github: createGithubReleases({ fetch, currentVersion }) }
}

const entry = (version: string, notes: string | null, extra: Record<string, unknown> = {}) => ({ tag_name: `v${version}`, draft: false, prerelease: false, body: notes, assets: [], ...extra })

/** Telefoni te 0.52.0, Release-i i fundit 0.54.1; `list` është përgjigja e dytë, me versionet e mëparshme. */
function skipped(list: () => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>) {
  const fetch = vi.fn(async (url: string, _init: { headers: Record<string, string> }) =>
    url.endsWith('/latest') ? { ok: true, status: 200, json: async (): Promise<unknown> => body() } : list(),
  )
  return { fetch, github: createGithubReleases({ fetch, currentVersion: '0.52.0' }) }
}

describe('versioni nga Release-i i GitHub-it', () => {
  it('pyet vetëm për Release-in e fundit, pa asnjë të dhënë tjetër', async () => {
    const { github, fetch } = setup()
    await github.latest()
    expect(fetch.mock.calls).toEqual([
      ['https://api.github.com/repos/keyeser33-hash/Vrull/releases/latest', { headers: { Accept: 'application/vnd.github+json' } }],
    ])
  })

  it('kthen formën që përditësuesi pranon: APK-ja e telefonit, digest-i, madhësia dhe rreshtat me vizë', async () => {
    const latest = await setup().github.latest()
    expect(latest).toEqual({
      version: '0.54.1',
      apk: 'TrainingHub-0.54.1.apk',
      sha256: SHA,
      bytes: 37_000_000,
      notes: ['App-i hapet pa server', 'Kopja automatike'],
      publishedAt: '2026-12-22T10:00:00Z',
    })
    expect(parseRelease(latest)).toEqual(latest)
  })

  it('pa trup Release-i nuk ka shënime', async () => {
    expect(await setup(200, body({ body: null })).github.latest()).toMatchObject({ notes: [] })
  })

  it('pa Release (404), pa APK, APK ende duke u ngarkuar ose pa digest: ende asnjë version', async () => {
    expect(await setup(404, { message: 'Not Found' }).github.latest()).toBeNull()
    expect(await setup(200, body({ assets: [] })).github.latest()).toBeNull()
    expect(await setup(200, body({ assets: [asset('TrainingHub-wear-0.54.1.apk')] })).github.latest()).toBeNull()
    expect(await setup(200, body({ assets: [asset('TrainingHub-0.54.1.apk', { state: 'starter' })] })).github.latest()).toBeNull()
    expect(await setup(200, body({ assets: [asset('TrainingHub-0.54.1.apk', { digest: null })] })).github.latest()).toBeNull()
    expect(await setup(200, body({ tag_name: 'prove' })).github.latest()).toBeNull()
  })

  it('kush kapërceu versione i merr shënimet e tyre, nga më i riu; versioni i telefonit, i fundit, draftet dhe trupat bosh jo', async () => {
    const { github, fetch } = skipped(async () => ({
      ok: true,
      status: 200,
      json: async () => [
        entry('0.54.1', '- App-i hapet pa server'),
        entry('0.53.0', '- Kardio'),
        entry('0.53.10', '- Dhjetë vjen pas nëntës'),
        entry('0.53.9', 'Pa rreshta me vizë'),
        entry('0.54.0', '- Draft', { draft: true }),
        entry('0.53.8', '- Provë', { prerelease: true }),
        entry('0.52.0', '- E kam'),
        entry('0.51.0', '- E vjetër'),
        { tag_name: 'prove', body: '- Pa version' },
        null,
      ],
    }))
    const latest = await github.latest()
    expect(latest).toMatchObject({
      version: '0.54.1',
      notes: ['App-i hapet pa server', 'Kopja automatike'],
      earlier: [
        { version: '0.53.10', notes: ['Dhjetë vjen pas nëntës'] },
        { version: '0.53.0', notes: ['Kardio'] },
      ],
    })
    expect(parseRelease(latest)).toEqual(latest)
    expect(fetch.mock.calls[1]).toEqual(['https://api.github.com/repos/keyeser33-hash/Vrull/releases?per_page=20', { headers: { Accept: 'application/vnd.github+json' } }])
  })

  it('pa listën e versioneve përditësimi vjen njësoj: gabim, kufi i GitHub-it, përgjigje e prishur ose e varur', async () => {
    const plain = await setup().github.latest()
    expect(plain).not.toHaveProperty('earlier')
    expect(await skipped(() => Promise.reject(new Error('rrjeti'))).github.latest()).toEqual(plain)
    expect(await skipped(async () => ({ ok: false, status: 403, json: async () => ({}) })).github.latest()).toEqual(plain)
    expect(await skipped(async () => ({ ok: true, status: 200, json: async () => ({ message: 'x' }) })).github.latest()).toEqual(plain)
    vi.useFakeTimers()
    try {
      const waiting = skipped(() => new Promise(() => {})).github.latest()
      await vi.advanceTimersByTimeAsync(4000)
      expect(await waiting).toEqual(plain)
    } finally {
      vi.useRealTimers()
    }
  })

  it('një përgjigje e ngadaltë e versionit nuk humbet nga pritja e listës: burimi kthehet brenda kufirit të tij', async () => {
    vi.useFakeTimers()
    try {
      const { fetch } = skipped(() => new Promise(() => {}))
      const slow = vi.fn(async (url: string, init: { headers: Record<string, string> }) => {
        if (url.endsWith('/latest')) await new Promise((resolve) => setTimeout(resolve, 7000))
        return fetch(url, init)
      })
      const github = createGithubReleases({ fetch: slow, currentVersion: '0.52.0' })
      const supabase = { latest: async () => null, downloadUrl: async () => '' }
      const found = createReleaseSources({ github, supabase, supabaseReady: () => false, currentVersion: '0.52.0' }).latest()
      await vi.advanceTimersByTimeAsync(10_000)
      expect(await found).toMatchObject({ version: '0.54.1' })
    } finally {
      vi.useRealTimers()
    }
  })

  it('çdo status tjetër është gabim', async () => {
    await expect(setup(403, { message: 'API rate limit exceeded' }).github.latest()).rejects.toThrow('403')
    await expect(setup(500, {}).github.latest()).rejects.toThrow('500')
  })

  it('lidhja e shkarkimit vjen nga leximi i fundit, përndryshe ndërtohet nga emri', async () => {
    const other = 'https://github.com/keyeser33-hash/Vrull/releases/download/v0.54.1/tjeter'
    const { github } = setup(200, body({ assets: [asset('TrainingHub-0.54.1.apk', { browser_download_url: other })] }))
    expect(await github.downloadUrl('TrainingHub-0.54.1.apk')).toBe(URL_054)
    await github.latest()
    expect(await github.downloadUrl('TrainingHub-0.54.1.apk')).toBe(other)
  })

  it('vetëm https dhe vetëm emrat TrainingHub-x.y.z.apk', async () => {
    const { github } = setup(200, body({ assets: [asset('TrainingHub-0.54.1.apk', { browser_download_url: 'http://github.com/a.apk' })] }))
    await github.latest()
    await expect(github.downloadUrl('TrainingHub-0.54.1.apk')).rejects.toThrow()
    for (const name of ['../../etc/passwd', 'TrainingHub-wear-0.54.1.apk', 'TrainingHub-0.54.apk', 'latest.json']) {
      await expect(github.downloadUrl(name)).rejects.toThrow()
    }
  })
})

// Trupi i Release-it merr "Çfarë ka të re" vetëm nga ky skedar (android-release.yml); pa të fleta e përditësimit del bosh.
it('versioni i package.json ka docs/whats-new/<versioni>.txt, me 1–12 rreshta', () => {
  const file = resolve(`docs/whats-new/${pkg.version}.txt`)
  expect(existsSync(file)).toBe(true)
  const lines = readFileSync(file, 'utf8').split('\n').filter((line) => line.trim())
  expect(lines.length).toBeGreaterThan(0)
  expect(lines.length).toBeLessThanOrEqual(12)
})
