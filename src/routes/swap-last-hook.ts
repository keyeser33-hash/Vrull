import { store, useLocalQuery } from '@/data/app-data'
import { hiddenIds } from '@/data/hidden-exercises'
import { type LastSwap, lastSwap } from '@/data/swap-memory'

/** Zëvendësuesi i herës së fundit i slotit (V243); `skip`: id-të e ushtrimeve që janë tashmë te stërvitja. */
export function useLastSwap(slotId: string, exceptSession: string | null, skip: string[]): LastSwap | null | undefined {
  return useLocalQuery(async () => lastSwap(store, { slotId, exceptSession, skip, hidden: await hiddenIds(store) }), [slotId, exceptSession, skip.join(',')])
}
