// Versioni i fundit nga Release-i publik i GitHub-it (SPEC §3b, V164): punon edhe kur Supabase është
// i ndalur. Kërkesa nuk ka asnjë të dhënë të përdoruesit; përgjigja kthehet në formën e latest.json.

import type { Release } from './updater'

const REPO = 'keyeser33-hash/Vrull'
const LATEST_URL = `https://api.github.com/repos/${REPO}/releases/latest`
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

export function createGithubReleases({ fetch }: { fetch: GithubFetch }) {
  /** Lidhja e APK-së nga leximi i fundit. */
  let known: { apk: string; url: string } | null = null

  return {
    /** null: pa Release, ose APK-ja ende s'është gati (mungon, po ngarkohet ose s'ka digest). */
    async latest(): Promise<Release | null> {
      const response = await fetch(LATEST_URL, { headers: { Accept: 'application/vnd.github+json' } })
      if (response.status === 404) {
        known = null
        return null
      }
      if (!response.ok) throw new Error(`GitHub u përgjigj me ${response.status}`)
      const release = (await response.json()) as GithubRelease
      known = null
      const version = typeof release.tag_name === 'string' ? TAG.exec(release.tag_name)?.[1] : undefined
      if (!version || !Array.isArray(release.assets)) return null
      const apk = `TrainingHub-${version}.apk`
      const asset = (release.assets as GithubAsset[]).find((item) => item.name === apk)
      if (!asset || asset.state !== 'uploaded') return null
      const sha256 = typeof asset.digest === 'string' ? DIGEST.exec(asset.digest)?.[1].toLowerCase() : undefined
      if (!sha256 || typeof asset.size !== 'number' || typeof release.published_at !== 'string') return null
      if (typeof asset.browser_download_url === 'string') known = { apk, url: asset.browser_download_url }
      return { version, apk, sha256, bytes: asset.size, notes: notesFrom(release.body), publishedAt: release.published_at }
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
