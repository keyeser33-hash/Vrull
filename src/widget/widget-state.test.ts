import { currentI18n, language } from '@/i18n'
import { type FrameInput, frameAt, framePoints, setupSnapshot, widgetFrame, widgetSnapshotOf } from './widget-state'

// Widget-i "Vrull sot" (V155): tekstet e tri rreshtave, butoni kryesor, uji që plotëson telefoni dhe pjesët e ditës.

const at = (day: number, hours: number, minutes = 0) => new Date(2026, 11, day, hours, minutes).getTime()

function input(changes: Partial<FrameInput> = {}): FrameInput {
  return {
    from: at(20, 10),
    until: at(21, 0),
    mode: 'train',
    dayName: 'Gjoks, triceps, pulpa',
    dayNumber: 1,
    template: 'shortcut_to_size',
    trainingTime: '18:00',
    loggedSets: 0,
    sets: 30,
    protein: { eatenG: 56, targetG: 176 },
    water: { date: '2026-12-20', from: at(20, 4), until: at(21, 4), totalMl: 1500, targetMl: 3500 },
    ...changes,
  }
}

afterEach(() => language.set('sq'))

describe('rreshtat e widget-it', () => {
  it('dita e stërvitjes: emri i ditës me orën, proteina që mbetet, uji, dhe "Fillo"', () => {
    const frame = widgetFrame(currentI18n(), input())
    expect(frame).toEqual({
      from: at(20, 10),
      until: at(21, 0),
      title: 'Gjoks, triceps, pulpa · 18:00',
      protein: 'Proteina: mbeten 120\u00a0g',
      proteinDay: { label: 'Proteina', text: 'Proteina 56 nga 176\u00a0g', value: '56', goal: 'nga 176\u00a0g' },
      water: { date: '2026-12-20', from: at(20, 4), until: at(21, 4), totalMl: 1500, text: 'Uji 1,5 nga 3,5\u00a0L', template: 'Uji {total} nga 3,5\u00a0L', goal: 'nga 3,5\u00a0L' },
      action: 'start',
      actionLabel: 'Fillo',
    })
  })

  it('seanca e hapur: setet e ruajtura dhe "Vazhdo"; pa emër dite, numri i stërvitjes', () => {
    expect(widgetFrame(currentI18n(), input({ mode: 'session', loggedSets: 6 }))).toMatchObject({ title: 'Gjoks, triceps, pulpa · 6 nga 30 sete', action: 'resume', actionLabel: 'Vazhdo' })
    expect(widgetFrame(currentI18n(), input({ dayName: null, dayNumber: 3 })).title).toBe('Stërvitja 3 · 18:00')
  })

  it('pushim, e bërë, pa program dhe programi i përfunduar hapin Sot', () => {
    const titles = (['rest', 'done', 'none', 'completed'] as const).map((mode) => {
      const frame = widgetFrame(currentI18n(), input({ mode }))
      expect(frame).toMatchObject({ action: 'open', actionLabel: 'Hap' })
      return frame.title
    })
    expect(titles).toEqual(['Ditë pushimi', 'U krye për sot', 'Pa program të hapur', 'Programi u përfundua'])
  })

  it('pauza (V233): deri kur, ose pa datë; edhe në anglisht', () => {
    expect(widgetFrame(currentI18n(), input({ mode: 'paused', returnsOn: '2027-01-05' }))).toMatchObject({ title: 'Në pauzë deri më 5 janar', action: 'open' })
    expect(widgetFrame(currentI18n(), input({ mode: 'paused', returnsOn: null })).title).toBe('Programi në pauzë')
    language.set('en')
    expect(widgetFrame(currentI18n(), input({ mode: 'paused', returnsOn: '2027-01-05' })).title).toBe('Paused until 5 January')
  })

  it('proteina e arritur mbyllet; pa objektiv (pa peshë) rreshti mungon, si edhe objektivi i ujit', () => {
    expect(widgetFrame(currentI18n(), input({ protein: { eatenG: 180, targetG: 176 } })).protein).toBe('Proteina u mbyll')
    // 175,6 g mbeten 0: rrumbullakimi nuk thotë "mbeten 0 g".
    expect(widgetFrame(currentI18n(), input({ protein: { eatenG: 175.6, targetG: 176 } })).protein).toBe('Proteina u mbyll')
    const bare = widgetFrame(currentI18n(), input({ protein: { eatenG: 0, targetG: null }, water: { ...input().water, totalMl: 250, targetMl: null } }))
    expect(bare.protein).toBeNull()
    expect(bare.water).toMatchObject({ text: 'Uji 0,25\u00a0L', template: 'Uji {total}\u00a0L' })
  })

  it('në anglisht, me pikën e dhjetëshes', () => {
    language.set('en')
    const i18n = currentI18n()
    expect(widgetFrame(i18n, input())).toMatchObject({ title: 'Chest, triceps, calves · 18:00', protein: 'Protein: 120\u00a0g to go', water: { text: 'Water 1.5 of 3.5\u00a0L' }, actionLabel: 'Start' })
    expect(widgetFrame(i18n, input({ mode: 'session', loggedSets: 1 })).title).toBe('Chest, triceps, calves · 1 of 30 sets')
    const snapshot = widgetSnapshotOf(i18n, [input()])
    expect(snapshot).toMatchObject({ label: 'Vrull today', decimal: '.', waterMl: 250, waterLabel: '+250\u00a0ml', waterShort: '+250', waterSpoken: 'Add 250 ml of water', stale: { title: 'Open Vrull for the new day', actionLabel: 'Open' } })
  })

  it('pamja shqip: "Vrull sot", presja, "+250 ml"; para hapave të parë vetëm "Hap", pa ujë', () => {
    expect(widgetSnapshotOf(currentI18n(), [input()])).toMatchObject({ version: 1, label: 'Vrull sot', decimal: ',', waterLabel: '+250\u00a0ml', waterSpoken: 'Shto 250 ml ujë' })
    const setup = setupSnapshot(currentI18n(), at(20, 10))
    expect(setup.frames).toEqual([{ from: at(20, 10), until: Number.MAX_SAFE_INTEGER, title: 'Hape Vrullin për të nisur', protein: null, proteinDay: null, water: null, action: 'open', actionLabel: 'Hap' }])
  })
})

describe('widget-i "Uji dhe proteina" (V255)', () => {
  it('proteina e ditës me synimin, edhe kur synimi u kalua', () => {
    expect(widgetFrame(currentI18n(), input({ protein: { eatenG: 1180, targetG: 176 } })).proteinDay).toEqual({ label: 'Proteina', text: 'Proteina 1\u00a0180 nga 176\u00a0g', value: '1\u00a0180', goal: 'nga 176\u00a0g' })
    expect(widgetFrame(currentI18n(), input({ mode: 'session', protein: { eatenG: 55.6, targetG: 176 } })).proteinDay?.value).toBe('56')
  })

  it('pa synim: vetëm sa u hëngër dhe sa u pi, me njësinë', () => {
    const bare = widgetFrame(currentI18n(), input({ protein: { eatenG: 30, targetG: null }, water: { ...input().water, targetMl: null } }))
    expect(bare.proteinDay).toEqual({ label: 'Proteina', text: 'Proteina 30\u00a0g', value: '30\u00a0g', goal: null })
    expect(bare.water?.goal).toBeNull()
  })

  it('në anglisht', () => {
    language.set('en')
    const frame = widgetFrame(currentI18n(), input())
    expect(frame.proteinDay).toEqual({ label: 'Protein', text: 'Protein 56 of 176\u00a0g', value: '56', goal: 'of 176\u00a0g' })
    expect(frame.water?.goal).toBe('of 3.5\u00a0L')
  })
})

describe('pjesët e ditës', () => {
  // Zgjimi 07:00: dita e ushqimit ndërrohet në 04:00.
  it('nga tani: mesnata (stërvitja), ndërrimi i ditës së ushqimit, mesnata e nesërme, deri në fund të ditës së nesërme', () => {
    expect(framePoints(new Date(at(20, 10)), [at(21, 4), at(22, 4)], at(22, 4))).toEqual([at(20, 10), at(21, 0), at(21, 4), at(22, 0), at(22, 4)])
  })

  it('pas mesnate, para ndërrimit: dita e ushqimit është ende dje', () => {
    expect(framePoints(new Date(at(21, 1)), [at(21, 4), at(22, 4)], at(22, 4))).toEqual([at(21, 1), at(21, 4), at(22, 0), at(22, 4)])
  })

  it('zgjimi para orës 03:00: ndërrimi bie në mesnatë dhe kufiri nuk përsëritet', () => {
    expect(framePoints(new Date(at(20, 10)), [at(21, 0), at(22, 0)], at(22, 0))).toEqual([at(20, 10), at(21, 0), at(22, 0)])
  })

  it('telefoni zgjedh pjesën e çastit; para të parës mbetet te e para, pas të fundit asnjë', () => {
    const snapshot = widgetSnapshotOf(currentI18n(), [
      input({ from: at(20, 10), until: at(21, 0) }),
      input({ from: at(21, 0), until: at(21, 4), mode: 'rest' }),
    ])
    expect(frameAt(snapshot, at(20, 9))?.title).toBe('Gjoks, triceps, pulpa · 18:00')
    expect(frameAt(snapshot, at(20, 23, 59))?.title).toBe('Gjoks, triceps, pulpa · 18:00')
    expect(frameAt(snapshot, at(21, 0))?.title).toBe('Ditë pushimi')
    expect(frameAt(snapshot, at(21, 4))).toBeNull()
  })
})
