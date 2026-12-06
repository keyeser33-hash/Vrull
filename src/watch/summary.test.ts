import { HR_MAX, HR_MIN, MIN_SAMPLES, summarizeHeartRate, type HeartSample } from './summary'

const at = (index: number) => 1_800_000_000_000 + index * 10_000
const run = (bpms: number[]): HeartSample[] => bpms.map((bpm, index) => [at(index), bpm])

describe('përmbledhja e zemrës', () => {
  it('mesatarja e rrumbullakët, maksimumi, numri dhe kohët', () => {
    const summary = summarizeHeartRate(run([120, 130, 140, 150, 160, 161]))
    expect(summary).toEqual({ avg: 144, max: 161, count: 6, from: at(0), to: at(5) })
  })

  it('mostrat jashtë 30–230 hidhen', () => {
    const summary = summarizeHeartRate(run([0, 29, 120, 120, 120, 120, 120, 120, 231, 300]))
    expect(summary).toMatchObject({ avg: 120, max: 120, count: 6 })
    expect(HR_MIN).toBe(30)
    expect(HR_MAX).toBe(230)
    expect(summarizeHeartRate(run([30, 30, 30, 30, 30, 230]))).toMatchObject({ max: 230, count: 6 })
  })

  it('pa minimumin e mostrave nuk ka përmbledhje', () => {
    expect(summarizeHeartRate(run(Array(MIN_SAMPLES - 1).fill(120)))).toBeNull()
    expect(summarizeHeartRate(run(Array(MIN_SAMPLES).fill(120)))).not.toBeNull()
    expect(summarizeHeartRate([])).toBeNull()
  })

  it('hedh vlerat që s\'janë numra dhe radhët e prishura', () => {
    const bad = [[at(0), Number.NaN], [at(1), '140'], [Number.NaN, 140], null, [at(2)]] as unknown as HeartSample[]
    expect(summarizeHeartRate([...bad, ...run([100, 100, 100, 100, 100, 100])])).toMatchObject({ count: 6 })
  })

  it('kohët jepen sipas radhës së kohës, edhe kur mostrat vijnë pa radhë', () => {
    const summary = summarizeHeartRate([...run([100, 110, 120, 130, 140, 150])].reverse())
    expect(summary).toMatchObject({ from: at(0), to: at(5) })
  })
})
