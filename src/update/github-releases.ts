// Versioni i fundit nga Release-i publik i GitHub-it (SPEC §3b, V164): punon edhe kur Supabase është
// i ndalur. Kërkesa nuk ka asnjë të dhënë të përdoruesit; përgjigja kthehet në formën e latest.json.

import { SOURCE_TIMEOUT_MS } from './sources'
import { compareVersions, type Release, type VersionNotes } from './updater'

const REPO = 'keyeser33-hash/Vrull'
const LATEST_URL = `https://api.github.com/repos/${REPO}/releases/latest`
const LIST_URL = `https://api.github.com/repos/${REPO}/releases?per_page=20`
const HEADERS = { Accept: 'application/vnd.github+json' }
/** Shënimet e versioneve të kapërcyera janë shtesë: sa kohë pritet për to, dhe sa versione dalin. */
const EARLIER_TIMEOUT_MS = 4000
/** Lista mbaron para kufirit të burimit: pa këtë, një `latest` i ngadaltë do të humbiste bashkë me të. */
const EARLIER_DEADLINE_MS = SOURCE_TIMEOUT_MS - 1000
const EARLIER_MAX = 5
const TAG = /^v?(\d+\.\d+\.\d+)$/
const APK_NAME = /^TrainingHub-(\d+\.\d+\.\d+)\.apk$/
const DIGEST = /^sha256:([0-9a-f]{64})$/i

export type GithubFetch = (url: string, init: { headers: Record<string, string> }) => Promise<Pick<Response, 'ok' | 'status' | 'json'>>

interface GithubAsset {
  name?: unknown
  state?: unknown
  size?: unknown
  digest?: unknown
  browser_download_url?: unknown
}

interface GithubRelease {
  tag_name?: unknown
  draft?: unknown
  prerelease?: unknown
  published_at?: unknown
  body?: unknown
  assets?: unknown
}

/** "Çfarë ka të re": rreshtat e trupit të Release-it që nisin me "- ". */
function notesFrom(body: unknown) {
  if (typeof body !== 'string') return []
  const lines = body.split(/\r?\n/).filter((line) => line.startsWith('- '))
  return [...new Set(lines.map((line) => line.slice(2).trim()).filter(Boolean))]
}

const versionOf = (release: GithubRelease) => (typeof release.tag_name === 'string' ? TAG.exec(release.tag_name)?.[1] : undefined)

/** Shënimet e versioneve mes `from` dhe `to`, nga më i riu; pa përgjigje brenda `wait` ms ose me përgjigje të prishur, bosh. */
async function earlierNotes(fetch: GithubFetch, from: string, to: string, wait: number): Promise<VersionNotes[]> {
  if (wait <= 0) return []
  let timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<null>((resolve) => (timer = setTimeout(resolve, wait, null)))
  try {
    const list = await Promise.race([fetch(LIST_URL, { headers: HEADERS }).then((response) => (response.ok ? response.json() : null)), late])
    if (!Array.isArray(list)) return []
    return (list as GithubRelease[])
      .flatMap((release) => {
        const version = release && release.draft !== true && release.prerelease !== true ? versionOf(release) : undefined
        const notes = notesFrom(release?.body)
        return version && notes.length > 0 && compareVersions(version, from) > 0 && compareVersions(version, to) < 0 ? [{ version, notes }] : []
      })
      .sort((a, b) => compareVersions(b.version, a.version))
      .slice(0, EARLIER_MAX)
  } catch {
    return []
  } finally {
    clearTimeout(timer)
  }
}

export function createGithubReleases({ fetch, currentVersion }: { fetch: GithubFetch; currentVersion: string }) {
  /** Lidhja e APK-së nga leximi i fundit. */
  let known: { apk: string; url: string } | null = null

  return {
    /** null: pa Release, ose APK-ja ende s'është gati (mungon, po ngarkohet ose s'ka digest). */
    async latest(): Promise<Release | null> {
      const started = performance.now()
      const response = await fetch(LATEST_URL, { headers: HEADERS })
      if (response.status === 404) {
        known = null
        return null
      }
      if (!response.ok) throw new Error(`GitHub u përgjigj me ${response.status}`)
      const release = (await response.json()) as GithubRelease
      known = null
      const version = versionOf(release)
      if (!version || !Array.isArray(release.assets)) return null
      const apk = `TrainingHub-${version}.apk`
      const asset = (release.assets as GithubAsset[]).find((item) => item.name === apk)
      if (!asset || asset.state !== 'uploaded') return null
      const sha256 = typeof asset.digest === 'string' ? DIGEST.exec(asset.digest)?.[1].toLowerCase() : undefined
      if (!sha256 || typeof asset.size !== 'number' || typeof release.published_at !== 'string') return null
      if (typeof asset.browser_download_url === 'string') known = { apk, url: asset.browser_download_url }
      // Kush ka kapërcyer versione i sheh të gjitha risitë, jo vetëm të fundit (V194); pyetja e dytë bëhet vetëm kur ka version të ri.
      const wait = Math.min(EARLIER_TIMEOUT_MS, EARLIER_DEADLINE_MS - (performance.now() - started))
      const earlier = compareVersions(version, currentVersion) > 0 ? await earlierNotes(fetch, currentVersion, version, wait) : []
      return { version, apk, sha256, bytes: asset.size, notes: notesFrom(release.body), publishedAt: release.published_at, ...(earlier.length > 0 ? { earlier } : {}) }
    },

    async downloadUrl(apk: string) {
      const version = APK_NAME.exec(apk)?.[1]
      if (!version) throw new Error('Emër APK-je i papritur')
      const url = known?.apk === apk ? known.url : `https://github.com/${REPO}/releases/download/v${version}/${apk}`
      if (!url.startsWith('https://')) throw new Error('Lidhja e shkarkimit nuk është https')
      return url
    },
  }
}
