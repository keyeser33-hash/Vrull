import type { Tracking } from './types'

// Ndryshimi i një ushtrimi tënd (V254): mënyra e matjes ndryshohet vetëm kur setet e vjetra dhe programi mbeten me kuptim.

export type TrackingLock =
  /** Ka sete: 40 kg × 8 do të lexoheshin si peshë shtesë, ose si sekonda. */
  | 'sets'
  /** Te një program me përsëritje ose me sekonda, që kalimi te ose nga "me kohë" do t'i prishte. */
  | 'programme'
  | null

export function trackingLock(from: Tracking, to: Tracking, use: { sets: number; planned: boolean }): TrackingLock {
  if (from === to) return null
  if (use.sets > 0) return 'sets'
  return use.planned && (from === 'timed') !== (to === 'timed') ? 'programme' : null
}
