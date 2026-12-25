import type { LocalStore } from './store'

// Segmentet e kapërcyera (rest-pause, drop set; V217) të seancës së hapur: ruhen në telefon (`writeDevice`)
// me id-në e seancës, si "Vetëm sot", që kapërcimi të mos kthehet kur seanca rihapet. Një seancë në një
// kohë: seanca tjetër e zëvendëson. Lexohet nga ekrani i seancës dhe nga njoftimi.

export const SKIPPED_SEGMENTS_KEY = 'skipped-segments'

/** Id-të e seteve, segmentin e të cilave përdoruesi e kapërceu në këtë seancë. */
export async function skippedSegments(store: LocalStore, sessionId: string): Promise<string[]> {
  const stored = (await store.readDevice(SKIPPED_SEGMENTS_KEY)) as { sessionId?: unknown; setIds?: unknown } | null | undefined
  if (stored?.sessionId !== sessionId || !Array.isArray(stored.setIds)) return []
  return stored.setIds.filter((id): id is string => typeof id === 'string')
}

export async function skipSegment(store: LocalStore, sessionId: string, setId: string): Promise<void> {
  const before = await skippedSegments(store, sessionId)
  await store.writeDevice(SKIPPED_SEGMENTS_KEY, { sessionId, setIds: [...before.filter((id) => id !== setId), setId] })
}
