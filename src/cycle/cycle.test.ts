import { averageLength, canStartToday, cycleDay, cyclePhase, DEFAULT_LENGTH, validateCycle, type CycleSpan } from './cycle'

// Cikli (V124): gjatësia mesatare, dita e ciklit, faza e vlerësuar dhe kufijtë e shënimit. Pa UI, pa bazë.

const c = (start: string, end: string | null = null): CycleSpan => ({ start, end })
// Tri cikle të plota prej 28 ditësh dhe një i katërt që po vazhdon.
const regular = [c('2026-09-01', '2026-09-05'), c('2026-09-29', '2026-10-03'), c('2026-10-27', '2026-10-31'), c('2026-11-24')]

describe('averageLength', () => {
  it('pa cikle ose me një të vetëm: parazgjedhja 28', () => {
    expect(averageLength([])).toBe(DEFAULT_LENGTH)
    expect(averageLength([c('2026-11-24')])).toBe(28)
  })

  it('mesatarja e 3 cikleve të fundit të plota (fillim te fillimi tjetër)', () => {
    expect(averageLength(regular)).toBe(28)
    // Pesë fillime: vetëm 3 hendeqet e fundit (30, 30, 30) vlejnë, jo i pari (24).
    const longer = [c('2026-06-01'), c('2026-06-25'), c('2026-07-25'), c('2026-08-24'), c('2026-09-23')]
    expect(averageLength(longer)).toBe(30)
  })

  it('nuk varet nga radha e dhënë', () => {
    expect(averageLength([...regular].reverse())).toBe(28)
  })

  it('kufizohet 21–45', () => {
    expect(averageLength([c('2026-01-01'), c('2026-01-17'), c('2026-02-02')])).toBe(21)
    expect(averageLength([c('2026-01-01'), c('2026-02-20')])).toBe(45)
  })

  it('injoron hendeqet nën 15 ose mbi 60 ditë (një "Filloi sot" i gabuar, muaj pa shënuar)', () => {
    // 28, pastaj një shtypje e dytë pas 2 ditësh, pastaj 26 ditë: vetëm 28 vlen nga çifti i parë.
    expect(averageLength([c('2026-09-01'), c('2026-09-29'), c('2026-10-01'), c('2026-10-27')])).toBe(27)
    expect(averageLength([c('2026-09-01'), c('2026-09-03')])).toBe(DEFAULT_LENGTH)
    // Tre muaj pa shënuar (91 ditë) nuk e çon mesataren te 45.
    expect(averageLength([c('2026-05-01'), c('2026-05-31'), c('2026-08-30')])).toBe(30)
    // Kufijtë: 15 dhe 60 vlejnë.
    expect(averageLength([c('2026-01-01'), c('2026-01-16')])).toBe(21)
    expect(averageLength([c('2026-01-01'), c('2026-03-02')])).toBe(45)
  })

  it('vetëm 3 hendeqet e fundit të vlefshme', () => {
    // Hendeqet: 24, 30, 5 (injorohet), 30, 30 → 30, 30, 30.
    const list = [c('2026-05-01'), c('2026-05-25'), c('2026-06-24'), c('2026-06-29'), c('2026-07-29'), c('2026-08-28')]
    expect(averageLength(list)).toBe(30)
  })
})

describe('canStartToday', () => {
  it('pa cikle, ose kur fillimi i fundit është 15 e më shumë ditë më parë', () => {
    expect(canStartToday([], '2026-12-09')).toBe(true)
    expect(canStartToday([c('2026-11-24', '2026-11-28')], '2026-12-09')).toBe(true)
    expect(canStartToday([c('2026-11-24')], '2026-12-09')).toBe(true)
  })

  it('jo kur cikli i fundit nisi më pak se 15 ditë më parë (edhe sot ose dje)', () => {
    expect(canStartToday([c('2026-11-25')], '2026-12-09')).toBe(false)
    expect(canStartToday([c('2026-12-08')], '2026-12-09')).toBe(false)
    expect(canStartToday([c('2026-12-09')], '2026-12-09')).toBe(false)
    // Radha e dhënë nuk ka rëndësi: vendos fillimi më i ri.
    expect(canStartToday([c('2026-12-01'), c('2026-10-01')], '2026-12-09')).toBe(false)
  })
})

describe('cycleDay', () => {
  it('dita 1 është fillimi; numëron nga cikli i fundit që ka nisur', () => {
    expect(cycleDay(regular, '2026-11-24')).toBe(1)
    expect(cycleDay(regular, '2026-12-05')).toBe(12)
    expect(cycleDay(regular, '2026-11-10')).toBe(15)
  })

  it('pa cikle, ose para ciklit të parë: null', () => {
    expect(cycleDay([], '2026-12-05')).toBeNull()
    expect(cycleDay(regular, '2026-08-31')).toBeNull()
  })
})

describe('cyclePhase', () => {
  it('menstruacionet nga fillimi deri te mbarimi', () => {
    expect(cyclePhase(regular, '2026-10-27')?.phase).toBe('menstrual')
    expect(cyclePhase(regular, '2026-10-31')?.phase).toBe('menstrual')
    expect(cyclePhase(regular, '2026-11-01')?.phase).toBe('follicular')
  })

  it('pa mbarim: 5 ditë menstruacione', () => {
    expect(cyclePhase(regular, '2026-11-28')).toEqual({ day: 5, phase: 'menstrual', length: 28 })
    expect(cyclePhase(regular, '2026-11-29')?.phase).toBe('follicular')
  })

  it('ovulimi rreth gjatësia − 14 (±1), folikulare para, luteale pas', () => {
    // Gjatësia 28: ovulimi dita 14, dritarja 13–15.
    expect(cyclePhase(regular, '2026-12-05')).toEqual({ day: 12, phase: 'follicular', length: 28 })
    expect(cyclePhase(regular, '2026-12-06')?.phase).toBe('ovulation')
    expect(cyclePhase(regular, '2026-12-07')?.phase).toBe('ovulation')
    expect(cyclePhase(regular, '2026-12-08')?.phase).toBe('ovulation')
    expect(cyclePhase(regular, '2026-12-09')).toEqual({ day: 16, phase: 'luteal', length: 28 })
  })

  it('kur dita kalon gjatësinë + 7: e panjohur', () => {
    expect(cyclePhase(regular, '2026-12-28')?.phase).toBe('luteal') // dita 35 = 28 + 7
    expect(cyclePhase(regular, '2026-12-29')).toEqual({ day: 36, phase: 'unknown', length: 28 })
  })

  it('pa cikle: null', () => {
    expect(cyclePhase([], '2026-12-05')).toBeNull()
  })
})

describe('validateCycle', () => {
  it('fillimi duhet të jetë datë e vlefshme; mbarimi mund të mungojë', () => {
    expect(validateCycle({ start: '2026-12-01', end: null })).toEqual({ ok: true, value: { start: '2026-12-01', end: null } })
    expect(validateCycle({ start: 'nesër', end: null })).toEqual({ ok: false, reason: 'start' })
    expect(validateCycle({ start: '2026-02-30', end: null })).toEqual({ ok: false, reason: 'start' })
  })

  it('mbarimi 0–14 ditë pas fillimit', () => {
    expect(validateCycle({ start: '2026-12-01', end: '2026-12-01' }).ok).toBe(true)
    expect(validateCycle({ start: '2026-12-01', end: '2026-12-15' }).ok).toBe(true)
    expect(validateCycle({ start: '2026-12-01', end: '2026-12-16' })).toEqual({ ok: false, reason: 'end-late' })
    expect(validateCycle({ start: '2026-12-02', end: '2026-12-01' })).toEqual({ ok: false, reason: 'end-early' })
  })
})
