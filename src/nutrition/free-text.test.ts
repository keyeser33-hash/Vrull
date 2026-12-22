import { beforeAll, describe, expect, it } from 'vitest'
import commonFile from '@/catalog/data/foods-common.json'
import { decodeFile } from '@/catalog/decode'
import type { CatalogFile, CatalogFood } from '@/catalog/types'
import { answerGrams, type FreeTextContext, readFreeText, sameWord } from './free-text'

const MACROS = { kcal: 100, proteinG: 10, carbsG: 10, fatG: 2 }
let catalog: CatalogFood[]
let context: FreeTextContext

beforeAll(() => {
  catalog = decodeFile(commonFile as unknown as CatalogFile)
  context = {
    language: 'sq',
    known: [
      { ref: 'f1', name: 'Kos grek 2%', per100: MACROS, portion: null, lastGrams: 180 },
      { ref: 'f2', name: 'Bukë e thekur integrale', per100: MACROS, portion: { label: '1 fetë', grams: 32 } },
    ],
    catalog,
    supplements: [
      { ref: 's1', name: 'Kreatinë' },
      { ref: 's2', name: 'Proteinë whey' },
    ],
    meals: [
      { key: 'breakfast_1', name: 'Mëngjesi' },
      { key: 'lunch', name: 'Dreka' },
      { key: 'dinner', name: 'Darka' },
      { key: 'bedtime', name: 'Para gjumit' },
    ],
  }
})

const read = (text: string, change: Partial<FreeTextContext> = {}) => readFreeText(text, { ...context, ...change })
const short = (text: string, change: Partial<FreeTextContext> = {}) => read(text, change).foods.map((row) => `${row.name} · ${row.grams}`)

describe('fjalët me mbaresa', () => {
  it.each([
    ['vezet', 'veze'], ['vezeve', 'veze'], ['buken', 'buke'], ['mollet', 'molle'], ['kosi', 'kos'], ['eggs', 'egg'], ['domatet', 'domate'],
  ])('%s = %s', (said, name) => expect(sameWord(said, name)).toBe(true))
  it.each([['kos', 'kokos'], ['mish', 'misher'], ['pule', 'pulla'], ['ve', 'veze']])('%s nuk është %s', (said, name) => expect(sameWord(said, name)).toBe(false))
})

describe('sasitë', () => {
  it('gramët, kilogramët dhe numrat dhjetorë', () => {
    expect(short('200 g domate')).toEqual(['Domate · 200'])
    expect(short('200g domate')).toEqual(['Domate · 200'])
    expect(short('0,5 kg domate')).toEqual(['Domate · 500'])
  })

  it('copat dhe fetat marrin gramët e vetë ushqimit', () => {
    expect(short('3 vezë')).toEqual(['Vezë · 150'])
    expect(short('dy feta bukë e bardhë')).toEqual(['Bukë e bardhë · 55'])
    expect(short('gjysmë vezë')).toEqual(['Vezë · 25'])
    expect(short('një e gjysmë vezë')).toEqual(['Vezë · 75'])
    expect(short('1 lugë gjelle mjaltë')).toEqual(['Mjaltë · 21'])
  })

  it('pa sasi: si herën e fundit për ushqimin e përdoruesit, i shënuar si vlerësim', () => {
    const [row] = read('kos grek').foods
    expect(row).toMatchObject({ food: { kind: 'known', ref: 'f1' }, grams: 180, estimated: true })
  })

  it('kafja numërohet me filxhanë: dy kafe janë dy, ndërsa dy qofte nuk janë dy pjata', () => {
    expect(short('një kafe')).toEqual([expect.stringMatching(/ · 59$/)])
    expect(short('2 kafe')).toEqual([expect.stringMatching(/ · 118$/)])
    expect(read('2 tavë kosi').foods[0].grams).toBeNull()
  })

  it('porcioni prej disa copash ose prej gjysme ndahet: numri i thënë është i copës (V174)', () => {
    expect(short('avokado')).toEqual([expect.stringMatching(/ · 100$/)])
    expect(short('një avokado')).toEqual([expect.stringMatching(/ · 200$/)])
    expect(short('gjysmë avokado')).toEqual([expect.stringMatching(/ · 100$/)])
    expect(short('10 qershi')).toEqual([expect.stringMatching(/ · 82$/)])
    expect(short('2 porcione qershi')).toEqual([expect.stringMatching(/ · 164$/)])
    expect(short('qershi')).toEqual([expect.stringMatching(/ · 82$/)])
    expect(short('4 ullinj')).toEqual([expect.stringMatching(/ · 1[01]$/)])
  })

  it('një sasi që nuk kthehet në gramë pyetet', () => {
    const [row] = read('2 feta kos grek').foods
    expect(row.grams).toBeNull()
    expect(row.options.length).toBeGreaterThan(1)
    expect(read('2 feta kos grek').notUnderstood).toEqual([])
  })
})

describe('ushqimet', () => {
  it('ushqimi i përdoruesit para atij të Listës', () => {
    expect(read('2 feta bukë integrale').foods[0]).toMatchObject({ food: { kind: 'known', ref: 'f2' }, grams: 64, estimated: false })
  })

  it('orizi në pjatë, jo i pagatuar; i pagatuar kur thuhet', () => {
    expect(short('200 g oriz')).toEqual(['Oriz i bardhë, i zier · 200'])
    expect(short('80 g oriz i pagatuar')).toEqual(['Oriz i bardhë, i pagatuar · 80'])
  })

  it('pjata shqiptare e tëra, jo pjesët e saj', () => {
    expect(short('byrek me djathë')).toEqual(['Byrek me djathë · 192'])
    expect(short('1 pjatë tavë kosi')).toEqual(['Tavë kosi · 554'])
  })

  it('"me" ndan dy ushqime kur bashkë nuk janë një', () => {
    expect(short('2 feta bukë integrale me 10 g gjalpë')).toEqual(['Bukë e thekur integrale · 64', 'Gjalpë · 10'])
  })

  it('pa diakritika dhe me mbaresa', () => {
    expect(short('3 vezet dhe 1 molle')).toEqual(['Vezë · 150', expect.stringMatching(/^Mollë · 1\d\d$/)])
  })

  it('anglisht', () => {
    expect(short('2 eggs and 1 banana', { language: 'en', known: [] })).toEqual([expect.stringMatching(/^Egg.* · 100$/), expect.stringMatching(/^Banana.* · 1[01]\d$/)])
  })

  it('çfarë nuk njihet kthehet me fjalët e përdoruesit', () => {
    const log = read('3 vezë, 2 zgjurla')
    expect(log.foods).toHaveLength(1)
    expect(log.notUnderstood).toEqual(['2 zgjurla'])
    expect(log.notUnderstood).not.toHaveLength(0)
  })
})

describe('vakti, dita, uji dhe suplementet', () => {
  it('vakti vlen derisa thuhet një tjetër', () => {
    const log = read('Në mëngjes 3 vezë dhe 200 g kos grek, në drekë 150 g gjoks pule')
    expect(log.foods.map((row) => row.meal)).toEqual(['breakfast_1', 'breakfast_1', 'lunch'])
    expect(log.notUnderstood).toEqual([])
  })

  it('dje', () => {
    expect(read('dje në darkë 150 g gjoks pule').foods[0]).toMatchObject({ meal: 'dinner', day: -1, grams: 150 })
  })

  it('uji me gota, ml dhe litra', () => {
    expect(read('2 gota ujë').water).toEqual([{ ml: 500, day: 0 }])
    expect(read('piva 1,5 l ujë').water).toEqual([{ ml: 1500, day: 0 }])
    expect(read('ujë 330 ml').water).toEqual([{ ml: 330, day: 0 }])
  })

  it('suplementet me dozat', () => {
    expect(read('2 lugë proteinë dhe kreatinë').supplements).toEqual([
      { ref: 's2', amount: 2, meal: null, day: 0 },
      { ref: 's1', amount: 1, meal: null, day: 0 },
    ])
  })

  it('një pyetje nuk është regjistrim', () => {
    const log = read('sa proteina më kanë mbetur?')
    expect(log.foods).toHaveLength(0)
    expect(log.notUnderstood).toEqual(['sa proteina më kanë mbetur?'])
  })

  it('setet mbeten të tëra për AI-në', () => {
    expect(read('200 g domate, bench 60 kg x 10').notUnderstood).toEqual(['bench 60 kg x 10'])
    expect(read('Squat 3 × 8 me 100 kg').notUnderstood).toEqual(['Squat 3 × 8 me 100 kg'])
  })

  it('setet e palestrës nuk bëhen ushqim', () => {
    const log = read('bench press 3x8 60 kg')
    expect(log.foods).toHaveLength(0)
    expect(log.notUnderstood).toHaveLength(1)
  })
})

describe('vaktet e mia', () => {
  const ownMeals = [{ ref: 'm1', name: 'Sanduiçi im' }, { ref: 'm2', name: 'Dreka e punës' }, { ref: 'm3', name: 'Kos me mjaltë dhe arra' }]
  it('njihen me emrin e tyre, me vaktin dhe sasinë e thënë', () => {
    const log = read('në mëngjes sanduiçin tim dhe një mollë, dreka e punës, në darkë 2 kos me mjaltë dhe arra', { ownMeals })
    expect(log.ownMeals).toEqual([
      { ref: 'm1', count: 1, meal: 'breakfast_1', day: 0 },
      { ref: 'm2', count: 1, meal: 'breakfast_1', day: 0 },
    ])
    expect(short('një mollë')).toHaveLength(1)
  })
  it('një fjalë e emrit nuk mjafton dhe gramët nuk vlejnë për një vakt', () => {
    expect(read('200 g kos', { ownMeals }).ownMeals).toEqual([])
    expect(read('kos', { ownMeals }).ownMeals).toEqual([])
    expect(read('dje 1/2 sanduiçi im', { ownMeals }).ownMeals).toEqual([{ ref: 'm1', count: 0.5, meal: null, day: -1 }])
  })
})

describe('përgjigjja te pyetja për sasinë', () => {
  const slices = [{ label: '1 fetë', grams: 80 }, { label: '2 feta', grams: 160 }]
  it.each([
    ['150 g', 150, ''], ['rreth 150 gram', 150, ''], ['150', 150, ''], ['0,2 kg', 200, ''], ['3 feta', 240, '3 feta'], ['një fetë e gjysmë', 120, 'një fetë e gjysmë'],
  ])('%s', (answer, grams, portion) => expect(answerGrams(answer, slices)).toEqual({ grams, portion }))
  it.each(['nuk e di', 'edhe një mollë', '3', '2 gota', ''])('"%s" nuk është vetëm një sasi', (answer) => expect(answerGrams(answer, slices)).toBeNull())
})
