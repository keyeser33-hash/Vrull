import { fitted, type PhasePoint, phaseSpans } from './exercise-phases'

const WIDTH = 326
const x = (index: number, count: number) => 30 + (index * (WIDTH - 60)) / (count - 1)
const points = (blocks: [position: number, name: string, weeks?: number, run?: number][]): PhasePoint[] =>
  blocks.map(([blockPosition, name, blockWeeks = 4, run = 1], index) => ({ run, blockPosition, name, blockWeeks, x: x(index, blocks.length) }))

describe('phaseSpans (V219)', () => {
  it('pa ndarje kur të gjitha pikat janë te i njëjti bllok', () => {
    expect(phaseSpans(points([[1, 'Faza 1'], [1, 'Faza 1']]), WIDTH, 'F')).toEqual([])
  })

  it('vija mes pikave dhe emri i plotë kur ka vend', () => {
    const spans = phaseSpans(points([[1, 'Faza 1'], [1, 'Faza 1'], [1, 'Faza 1'], [2, 'Faza 2'], [2, 'Faza 2'], [2, 'Faza 2']]), WIDTH, 'F')
    expect(spans.map((span) => span.label)).toEqual(['Faza 1', 'Faza 2'])
    expect(spans[1].from).toBeCloseTo((x(2, 6) + x(3, 6)) / 2)
  })

  it('emrat e gjatë priten, "Faza 3" shkurtohet, Java 0 nuk përsëritet, xhiroja e dytë ndahet', () => {
    const long = phaseSpans(points([[1, 'Hipertrofi me vëllim të lartë'], [2, 'Forca maksimale me shufër'], [2, 'Forca maksimale me shufër']]), WIDTH, 'F')
    // I pari ka një pikë dhe pritet; i dyti ka dy dhe e mban emrin e plotë.
    expect(long.map((span) => span.label)).toEqual([expect.stringMatching(/^Hipertr.*…$/), 'Forca maksimale me shufër'])
    const tight = phaseSpans(points([[0, 'Java 0', 1], [1, 'Faza 1'], [1, 'Faza 1'], [1, 'Faza 1'], [1, 'Faza 1'], [2, 'Phase 12345 6']]), WIDTH, 'F')
    expect(tight[0].label).toBeNull()
    const narrow = phaseSpans(points([[3, 'Faza e tretë 3'], [1, 'Faza 1', 4, 2], [1, 'Faza 1', 4, 2], [1, 'Faza 1', 4, 2], [1, 'Faza 1', 4, 2], [1, 'Faza 1', 4, 2]]), WIDTH, 'F')
    expect(narrow).toHaveLength(2)
    expect(phaseSpans(points([[1, 'Phase 100'], [2, 'Phase 2'], [3, 'Phase 3'], [3, 'Phase 3'], [3, 'Phase 3'], [3, 'Phase 3']]), WIDTH, 'Ph')[0].label).toBe('Ph100')
  })

  it('fitted', () => expect([fitted('Java 0', 52), fitted('Teknika dhe peshat', 52)]).toEqual(['Java 0', 'Teknika…']))
})
