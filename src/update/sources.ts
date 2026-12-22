// Dy burimet e versionit të ri (SPEC §3b, V164): GitHub-i pyetet gjithmonë, Supabase-i vetëm me
// sesion. Fiton versioni më i ri, dhe mjafton që njëri të përgjigjet.

import { compareVersions, parseRelease, type Release } from './updater'

export interface ReleaseSource {
  latest(): Promise<unknown>
  downloadUrl(apk: string): Promise<string>
}

const TIMEOUT_MS = 10_000

/** Një kërkesë e varur nuk e mban kontrollin: pas kufirit vlen si dështim. */
function withTimeout<T>(promise: Promise<T>, ms: number) {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Burimi i versionit nuk u përgjigj në kohë')), ms)
    promise.then(resolve, reject).finally(() => clearTimeout(timer))
  })
}

export function createReleaseSources({
  github,
  supabase,
  supabaseReady,
  timeoutMs = TIMEOUT_MS,
}: {
  github: ReleaseSource
  supabase: ReleaseSource
  supabaseReady: () => boolean
  timeoutMs?: number
}) {
  /** Burimi që dha versionin e leximit të fundit. */
  let picked: { apk: string; source: ReleaseSource } | null = null

  return {
    async latest(): Promise<Release | null> {
      // GitHub-i i pari: me version të njëjtë fiton ai.
      const asked = supabaseReady() ? [github, supabase] : [github]
      const results = await Promise.allSettled(asked.map((source) => withTimeout(source.latest(), timeoutMs)))
      let best: { release: Release; source: ReleaseSource } | null = null
      results.forEach((result, index) => {
        const release = result.status === 'fulfilled' ? parseRelease(result.value) : null
        if (release && (!best || compareVersions(release.version, best.release.version) > 0)) best = { release, source: asked[index] }
      })
      const winner = best as { release: Release; source: ReleaseSource } | null
      if (!winner && results.every((result) => result.status === 'rejected')) throw (results[0] as PromiseRejectedResult).reason
      picked = winner && { apk: winner.release.apk, source: winner.source }
      return winner?.release ?? null
    },

    downloadUrl(apk: string) {
      return (picked?.apk === apk ? picked.source : github).downloadUrl(apk)
    },
  }
}
