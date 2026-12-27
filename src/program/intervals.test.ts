import {
  clampProtocol,
  cue,
  DEFAULT_CUSTOM,
  doneMs,
  doneMinutes,
  finalMinutes,
  isRun,
  pauseRun,
  phases,
  position,
  PRESETS,
  resumeRun,
  skipPhase,
  startRun,
  stopRun,
  totalSeconds,
  viewAt,
} from './intervals'

const T = Date.UTC(2099, 0, 1, 10)
const at = (seconds: number) => T + seconds * 1000
const tabata = () => startRun('tabata', PRESETS.tabata, T)

describe('fazat e protokollit', () => {
  it('Tabata: gati 5 s, 8 punë 20 s dhe 7 pushime 10 s mes tyre', () => {
    const list = phases(PRESETS.tabata)
    expect(list[0]).toEqual({ kind: 'ready', seconds: 5, round: 0 })
    expect(list.filter((p) => p.kind === 'work')).toHaveLength(8)
    expect(list.filter((p) => p.kind === 'rest')).toHaveLength(7)
    expect(list.at(-1)).toEqual({ kind: 'work', seconds: 20, round: 8 })
    expect(totalSeconds(PRESETS.tabata)).toBe(8 * 20 + 7 * 10)
  })

  it('30/30 dhjetë herë dhe 4 × 4 min me 3 min lehtë mes tyre', () => {
    expect(totalSeconds(PRESETS.thirty)).toBe(10 * 30 + 9 * 30)
    expect(totalSeconds(PRESETS.fourByFour)).toBe(4 * 240 + 3 * 180)
  })

  it('ngrohja dhe shtruarja hyjnë vetëm kur janë mbi zero; pa pushim nuk ka fazë pushimi', () => {
    const list = phases({ work: 40, rest: 0, rounds: 2, warmup: 60, cooldown: 120 })
    expect(list.map((p) => p.kind)).toEqual(['ready', 'warmup', 'work', 'work', 'cooldown'])
  })
})

describe('vendi sipas kohës së vërtetë', () => {
  it('gjen fazën dhe sekondat që mbeten', () => {
    expect(viewAt(tabata(), at(0))).toMatchObject({ phase: { kind: 'ready' }, left: 5, done: false })
    expect(viewAt(tabata(), at(5))).toMatchObject({ phase: { kind: 'work', round: 1 }, left: 20, next: { kind: 'rest' } })
    expect(viewAt(tabata(), at(24.5))).toMatchObject({ phase: { kind: 'work' }, left: 1 })
    expect(viewAt(tabata(), at(25))).toMatchObject({ phase: { kind: 'rest' }, left: 10, next: { kind: 'work', round: 2 } })
    expect(viewAt(tabata(), at(36))).toMatchObject({ phase: { kind: 'work', round: 2 }, left: 19 })
  })

  it('pas një kohe të gjatë (app-i i mbyllur) del fundi, me minutat e protokollit', () => {
    const view = viewAt(tabata(), at(3600))
    expect(view).toMatchObject({ done: true, phase: null, left: 0, totalLeft: 0 })
    expect(doneMs(tabata(), at(3600))).toBe(230_000)
    expect(doneMinutes(tabata(), at(3600))).toBe(4)
    expect(finalMinutes(tabata())).toBe(4)
    expect(finalMinutes(stopRun(tabata(), at(36)))).toBe(1)
  })

  it('ora e kthyer prapa nuk del nën zero', () => {
    expect(position(tabata(), at(-100))).toBe(0)
  })

  it('pauza ndal orën dhe vazhdimi nis aty ku ishte', () => {
    const paused = pauseRun(tabata(), at(10))
    expect(viewAt(paused, at(500))).toMatchObject({ phase: { kind: 'work' }, left: 15, paused: true })
    const resumed = resumeRun(paused, at(500))
    expect(viewAt(resumed, at(505))).toMatchObject({ left: 10, paused: false })
    expect(doneMs(resumed, at(505))).toBe(10_000)
  })

  it('kalimi i fazës çon te fillimi i tjetrës dhe koha e kapërcyer nuk numërohet si e bërë', () => {
    const skipped = skipPhase(tabata(), at(10)) // 5 s punë të bëra
    expect(viewAt(skipped, at(10))).toMatchObject({ phase: { kind: 'rest' }, left: 10 })
    expect(doneMs(skipped, at(12))).toBe(5_000 + 2_000)
    // Gjatë pauzës kalon fazën dhe mbetet në pauzë.
    const paused = skipPhase(pauseRun(tabata(), at(10)), at(99))
    expect(viewAt(paused, at(200))).toMatchObject({ phase: { kind: 'rest' }, left: 10, paused: true })
  })

  it('kalimi i "gati" nuk heq nga e bëra; kalimi i fazës së fundit e mbaron', () => {
    const started = skipPhase(tabata(), at(2))
    expect(doneMs(started, at(12))).toBe(10_000)
    let run = tabata()
    for (let i = 0; i < 20; i++) run = skipPhase(run, at(0))
    expect(viewAt(run, at(0)).done).toBe(true)
    expect(doneMs(run, at(0))).toBe(0)
  })

  it('"Ndalo" e mbyll me atë që u bë, dhe ora nuk ecën më', () => {
    const stopped = stopRun(startRun('fourByFour', PRESETS.fourByFour, T), at(5 + 130))
    expect(viewAt(stopped, at(10_000))).toMatchObject({ done: true, stopped: true })
    expect(doneMs(stopped, at(10_000))).toBe(130_000)
    expect(doneMinutes(stopped, at(10_000))).toBe(2)
  })

  it('nën gjysmë minute nuk ka çfarë të shënohet', () => {
    expect(doneMinutes(stopRun(tabata(), at(20)), at(20))).toBe(0)
    expect(doneMinutes(stopRun(tabata(), at(36)), at(36))).toBe(1)
  })
})

describe('sinjalet', () => {
  const cueAt = (seconds: number, run = tabata()) => cue(viewAt(run, at(seconds)))
  it('3, 2, 1 para çdo ndërrimi dhe një çelës i ri për çdo fazë', () => {
    expect(cueAt(22)).toMatchObject({ count: 3 })
    expect(cueAt(23)).toMatchObject({ count: 2 })
    expect(cueAt(24)).toMatchObject({ count: 1 })
    expect(cueAt(10)).toMatchObject({ count: null })
    expect(cueAt(24)!.phase).not.toBe(cueAt(25)!.phase)
  })
  it('në fund sinjali i fundit; në pauzë asnjë', () => {
    expect(cueAt(999)).toMatchObject({ phase: 'done', count: null })
    expect(cueAt(10, pauseRun(tabata(), at(9)))).toBeNull()
  })
})

describe('vlerat e ruajtura', () => {
  it('"Të miat" mbahet brenda kufijve', () => {
    expect(clampProtocol({ work: 1, rest: -4, rounds: 500, warmup: 99999, cooldown: 'x' })).toEqual({ work: 5, rest: 0, rounds: 50, warmup: 1200, cooldown: DEFAULT_CUSTOM.cooldown })
    expect(clampProtocol(null)).toEqual(DEFAULT_CUSTOM)
  })
  it('një numërim i prishur nga ruajtja nuk pranohet', () => {
    const run = skipPhase(tabata(), at(10))
    expect(isRun(JSON.parse(JSON.stringify(run)))).toBe(true)
    expect(isRun(null)).toBe(false)
    expect(isRun({ startedAt: 'x' })).toBe(false)
    expect(isRun({ ...run, protocol: null })).toBe(false)
  })
})
