// Fazat te grafiku i 1RM-së (V219, d13), pa UI: ku ndahen dhe çfarë emri hyn në gjerësinë e secilës.

/** Gjerësia e një shkronje 12 px te grafiku, me tepri. */
const CHAR = 6.5

/** Teksti i shkurtuar me "…" që të hyjë në `space`. */
export function fitted(text: string, space: number): string {
  const room = Math.max(2, Math.floor(space / CHAR))
  return text.length <= room ? text : `${text.slice(0, room - 1).trimEnd()}…`
}

export interface PhasePoint {
  run: number
  blockPosition: number
  blockWeeks: number
  /** Emri i bllokut në gjuhën e app-it. */
  name: string
  x: number
}

export interface PhaseSpan {
  /** Fillimi i fazës; pas të parës aty vjen vija ndarëse. */
  from: number
  /** Mesi i emrit, brenda grafikut. */
  center: number
  /** Null te një bllok me një javë ("Java 0"): boshti e thotë tashmë emrin. */
  label: string | null
}

/**
 * Një pjesë për çdo bllok (dhe xhiro) që pikat përshkojnë; bosh kur janë të gjitha te i njëjti. Emri i plotë kur ka vend,
 * përndryshe `short` me numrin ("F2") për "Faza 2", ose i prerë.
 */
export function phaseSpans(points: readonly PhasePoint[], width: number, short: string): PhaseSpan[] {
  const starts = points.flatMap((point, index) => (index === 0 || point.run !== points[index - 1].run || point.blockPosition !== points[index - 1].blockPosition ? [index] : []))
  if (starts.length < 2) return []
  const edges = starts.map((index) => (index === 0 ? 0 : (points[index - 1].x + points[index].x) / 2))
  return starts.map((index, at) => {
    const point = points[index]
    const [from, to] = [edges[at], edges[at + 1] ?? width]
    const space = to - from - 4
    const number = /^\S+ (\d+)$/.exec(point.name)?.[1]
    const label = point.blockWeeks === 1 ? null : point.name.length * CHAR <= space ? point.name : number ? `${short}${number}` : fitted(point.name, space)
    const half = ((label?.length ?? 0) * CHAR) / 2
    return { from, center: Math.min(width - half, Math.max(half, (from + to) / 2)), label }
  })
}
