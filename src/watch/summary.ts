// Përmbledhja e zemrës së një seance (V131), pa UI: mesatarja dhe maksimumi nga mostrat që dërgon ora. Mostrat jashtë
// 30–230 bpm (sensori pa kontakt me lëkurën, ose gabim leximi) hidhen. Me më pak se `MIN_SAMPLES` mostra të vlefshme
// (rreth një minutë me një mostër çdo ~10 s) nuk tregohet asgjë: një mesatare nga disa sekonda nuk thotë gjë.

/** Një mostër: [koha në ms (epokë), bpm], siç e dërgon ora (`/vrull/hr`). */
export type HeartSample = [number, number]

export const HR_MIN = 30
export const HR_MAX = 230
export const MIN_SAMPLES = 6

export interface HeartSummary {
  avg: number
  max: number
  count: number
  from: number
  to: number
}

const valid = (sample: unknown): sample is HeartSample =>
  Array.isArray(sample) &&
  typeof sample[0] === 'number' &&
  Number.isFinite(sample[0]) &&
  typeof sample[1] === 'number' &&
  Number.isFinite(sample[1]) &&
  sample[1] >= HR_MIN &&
  sample[1] <= HR_MAX

/** Mesatarja (e rrumbullakët), maksimumi, numri i mostrave të vlefshme dhe kohët e para e të fundit; null pa mjaftueshëm mostra. */
export function summarizeHeartRate(samples: readonly unknown[]): HeartSummary | null {
  const good = samples.filter(valid)
  if (good.length < MIN_SAMPLES) return null
  const times = good.map((sample) => sample[0])
  const bpms = good.map((sample) => sample[1])
  return {
    avg: Math.round(bpms.reduce((sum, bpm) => sum + bpm, 0) / bpms.length),
    max: Math.max(...bpms),
    count: good.length,
    from: Math.min(...times),
    to: Math.max(...times),
  }
}
