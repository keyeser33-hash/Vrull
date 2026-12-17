// Gjendja e rripit të seancës së hapur (V148), pa UI: pushimi që numëron ose minutat që nga nisja.

export type StripState =
  | { kind: 'rest'; remaining: number; ratio: number }
  | { kind: 'open'; minutes: number }

/** m:ss, p.sh. 83 sekonda bëhen "1:23". */
export function clockText(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds))
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`
}

/** Minutat e plota që nga nisja; 0 kur nisja mungon, nuk lexohet ose është më vonë se ora. */
export function minutesSince(startedAt: string | null, now: number): number {
  const started = startedAt ? Date.parse(startedAt) : NaN
  return Number.isFinite(started) ? Math.max(0, Math.floor((now - started) / 60_000)) : 0
}

/** Pushimi mbizotëron sa kohë numëron; kur mbaron, rripi kalon te "Seanca e hapur". */
export function stripState(input: { restRunning: boolean; restRemaining: number; restTotal: number; startedAt: string | null; now: number }): StripState {
  if (input.restRunning && input.restRemaining > 0) {
    const ratio = input.restTotal > 0 ? Math.min(1, input.restRemaining / input.restTotal) : 0
    return { kind: 'rest', remaining: input.restRemaining, ratio }
  }
  return { kind: 'open', minutes: minutesSince(input.startedAt, input.now) }
}
