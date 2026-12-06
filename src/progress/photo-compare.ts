import { POSES, type PhotoDay, type PhotoRef, type Pose } from '@/data/photos'
import { shiftDate } from '@/lib/calendar'
import type { Weight } from '@/nutrition/weekly-check'
import { mondayOf, weekWeight } from './weekly-goals'

// Fotot krah për krah (V123, SPEC §0.3m), pa UI: pozat me të paktën dy data, çifti Para · Pas (parazgjedhja
// data e parë dhe e fundit e pozës) dhe pesha e javës së secilës foto. Fotot nuk dalin nga telefoni.

/** Datat e një poze, nga e vjetra te e reja. */
export function poseDates(timeline: readonly PhotoDay[], pose: Pose): string[] {
  return timeline
    .filter((day) => day.photos[pose])
    .map((day) => day.date)
    .sort()
}

/** Pozat që kanë të paktën dy data, me radhën e ekranit. */
export function comparablePoses(timeline: readonly PhotoDay[]): Pose[] {
  return POSES.filter((pose) => poseDates(timeline, pose).length >= 2)
}

export interface ComparedPhoto {
  date: string
  photo: PhotoRef
}

export interface ComparePair {
  pose: Pose
  /** Pozat që mund të zgjidhen. */
  poses: Pose[]
  before: ComparedPhoto
  after: ComparedPhoto
  /** Datat që mund të zgjidhen për Para: të gjitha para datës së Pas-it. */
  beforeOptions: string[]
  /** Datat për Pas: të gjitha pas datës së Para-s. */
  afterOptions: string[]
}

/**
 * Çifti që tregohet: poza e kërkuar (ose e para që krahasohet), datat e kërkuara kur vlejnë (ka foto, Para
 * para Pas-it), përndryshe data e parë dhe e fundit. Null kur asnjë pozë nuk ka dy data.
 */
export function comparePair(timeline: readonly PhotoDay[], requested: { pose?: Pose; before?: string; after?: string }): ComparePair | null {
  const poses = comparablePoses(timeline)
  if (poses.length === 0) return null
  const pose = requested.pose && poses.includes(requested.pose) ? requested.pose : poses[0]
  const dates = poseDates(timeline, pose)
  const first = dates[0]
  const last = dates[dates.length - 1]
  let before = requested.before && dates.includes(requested.before) ? requested.before : first
  let after = requested.after && dates.includes(requested.after) ? requested.after : last
  // Një zgjedhje që prish radhën Para < Pas kthehet te parazgjedhja.
  if (before >= after) [before, after] = [first, last]
  const photoOn = (date: string) => timeline.find((day) => day.date === date)!.photos[pose]!
  return {
    pose,
    poses,
    before: { date: before, photo: photoOn(before) },
    after: { date: after, photo: photoOn(after) },
    beforeOptions: dates.filter((date) => date < after),
    afterOptions: dates.filter((date) => date > before),
  }
}

/** Pesha e javës kalendarike të fotos (mesatarja e peshimeve e hënë–e diel, `weekWeight`); null pa peshim. */
export function photoWeekWeight(weights: readonly Weight[], date: string): number | null {
  return weekWeight(weights, shiftDate(mondayOf(date), 6)).averageKg
}
