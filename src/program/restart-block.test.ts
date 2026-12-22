import { restartBlock } from './engine'
import { SHORTCUT_TO_SIZE } from './shortcut-to-size'
import { templateById } from './templates'

describe('blloku ku nis "Rinis programin" (V167b)', () => {
  it('Shortcut to Size: pas Javës 0, edhe kur blloqet vijnë pa radhë', () => {
    const { blocks } = SHORTCUT_TO_SIZE.program
    expect(restartBlock(blocks).name).toBe('Faza 1')
    expect(restartBlock([...blocks].reverse()).name).toBe('Faza 1')
  })

  it('shablloni pa Javë 0: blloku i parë nuk kapërcehet', () => {
    const { blocks } = templateById('ppl_periodized_6').program
    expect(blocks.length).toBeGreaterThan(1)
    expect(blocks[0].weeks).toBeGreaterThan(1)
    expect(restartBlock(blocks)).toBe(blocks[0])
  })

  it('programi me një bllok të vetëm, edhe prej një jave', () => {
    expect(restartBlock([{ position: 0, weeks: 8 }])).toEqual({ position: 0, weeks: 8 })
    expect(restartBlock([{ position: 0, weeks: 1 }])).toEqual({ position: 0, weeks: 1 })
  })
})
