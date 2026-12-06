// Karta ime te miqtë (V99b): rishkruhet në heshtje pas çdo sinkronizimi të suksesshëm që solli ndryshim, jo vetëm kur
// hapet Miqtë, që renditja e grupit të mos mbetet e vjetër. Në plan të dytë: vetëm me internet, vetëm kur kam emër,
// jo më shpesh se një herë në 2 minuta, dhe një gabim nuk del askund (herën tjetër provohet sërish).

export const CARD_REFRESH_GAP_MS = 2 * 60_000

export interface CardRefreshOptions {
  now: () => number
  isOnline: () => boolean
  /** Emri im te miqtë; null kur s'kam kartë (atëherë nuk bëhet asgjë). */
  name: () => string | null
  publish: (name: string) => Promise<void>
  gapMs?: number
}

export function createCardRefresher(options: CardRefreshOptions) {
  const gap = options.gapMs ?? CARD_REFRESH_GAP_MS
  let last = Number.NEGATIVE_INFINITY
  let running = false
  return {
    /** Thirret pas një sinkronizimi të suksesshëm; kthen true kur karta u dërgua. */
    async notify(): Promise<boolean> {
      if (running || !options.isOnline() || options.now() - last < gap) return false
      const name = options.name()
      if (!name) return false
      running = true
      // Koha shënohet para dërgimit: edhe një gabim pret 2 minuta, që rrjeti i keq të mos e godasë serverin.
      last = options.now()
      try {
        await options.publish(name)
        return true
      } catch {
        return false
      } finally {
        running = false
      }
    },
  }
}

/** A solli sinkronizimi diçka të re (dërgoi ose mori rreshta)? Një rreth bosh çdo 5 minuta nuk e ndryshon kartën. */
export function syncChangedData(last: { status: string; pushed: number; pulled: number } | undefined): boolean {
  return last?.status === 'ok' && last.pushed + last.pulled > 0
}
