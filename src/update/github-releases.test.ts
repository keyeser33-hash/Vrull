import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import pkg from '../../package.json'
import { createGithubReleases } from './github-releases'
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

function setup(status = 200, json: unknown = body()) {
  const fetch = vi.fn(async (_url: string, _init: { headers: Record<string, string> }) => ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => json,
  }))
  return { fetch, github: createGithubReleases({ fetch }) }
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
