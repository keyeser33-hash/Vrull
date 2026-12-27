import { beforeAll, describe, expect, it } from 'vitest'
import commonFile from '@/catalog/data/foods-common.json'
import { decodeFile } from '@/catalog/decode'
import type { CatalogFile, CatalogFood } from '@/catalog/types'
import { answerGrams, EVERYDAY, foodQueries, foodQuery, joinedOnly, type FreeTextContext, readFreeText, readsInBox, sameWord, waitsForServer } from './free-text'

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
      { ref: 'm3', count: 2, meal: 'dinner', day: 0 },
    ])
    expect(log.notUnderstood).toEqual([])
    expect(short('një mollë')).toHaveLength(1)
  })
  it('një fjalë e emrit nuk mjafton dhe gramët nuk vlejnë për një vakt', () => {
    expect(read('200 g kos', { ownMeals }).ownMeals).toEqual([])
    expect(read('kos', { ownMeals }).ownMeals).toEqual([])
    expect(read('dje 1/2 sanduiçi im', { ownMeals }).ownMeals).toEqual([{ ref: 'm1', count: 0.5, meal: null, day: -1 }])
  })
})

describe('vakti dhe dita në fjali (rishikimi i Valës 17)', () => {
  const rows = (text: string, change: Partial<FreeTextContext> = {}) => read(text, change).foods.map((row) => `${row.name.split(/[ ,]/)[0]} ${row.meal ?? '-'} ${row.day}`)

  it('pas ushqimeve vlen edhe për ato para tij', () => {
    expect(rows('2 vezë dhe një fetë bukë në mëngjes')).toEqual(['Vezë breakfast_1 0', 'Bukë breakfast_1 0'])
    expect(rows('200 g domate dhe 150 g oriz dje')).toEqual(['Domate - -1', 'Oriz - -1'])
    expect(rows('200 g domate, 150 g oriz, dje në drekë')).toEqual(['Domate lunch -1', 'Oriz lunch -1'])
    expect(rows('2 vezë në mëngjes, 200 g domate dhe 150 g oriz në drekë')).toEqual(['Vezë breakfast_1 0', 'Domate lunch 0', 'Oriz lunch 0'])
  })

  it('para ushqimeve vlen që aty e tutje, dhe një tjetër e ndërron', () => {
    expect(rows('në mëngjes 2 vezë, një mollë, në drekë 200 g domate')).toEqual(['Vezë breakfast_1 0', 'Mollë breakfast_1 0', 'Domate lunch 0'])
    expect(rows('mengjes 3 veze dreke 200 g domate')).toEqual(['Vezë breakfast_1 0', 'Domate lunch 0'])
    expect(rows('3 veze mengjes 200 g domate dreke')).toEqual(['Vezë breakfast_1 0', 'Domate lunch 0'])
    expect(rows('Mëngjesi:\n3 vezë\nDreka:\n200 g domate\n1 mollë')).toEqual(['Vezë breakfast_1 0', 'Domate lunch 0', 'Mollë lunch 0'])
    // Një fjali e re nuk e ndryshon atë që u tha para saj.
    expect(rows('3 vezë. 200 g domate në drekë')).toEqual(['Vezë - 0', 'Domate lunch 0'])
  })

  it('"sot" e mbyll "dje"', () => {
    expect(rows('hengra sot 200 g domate')).toEqual(['Domate - 0'])
    expect(rows('dje 2 veze, sot 3 veze, 1 molle')).toEqual(['Vezë - -1', 'Vezë - 0', 'Mollë - 0'])
  })

  it('"mbrëmë" është darka e djeshme (pas mesnate e zgjidh drafti i kutisë, V248)', () => {
    expect(rows('mbrëmë 200 g domate')).toEqual(['Domate dinner -1'])
    expect(rows('last night 200 g domate', { clock: { hour: 9 } })).toEqual(['Domate dinner -1'])
  })

  it('"snack" ndjek orën, "zemër" është pasdite, dhe zemra e pulës është mish', () => {
    const meals = [...context.meals, { key: 'snack_am' as const, name: 'Snack paradite' }, { key: 'snack_pm' as const, name: 'Snack pasdite' }]
    expect(rows('snack 1 molle', { meals, clock: { hour: 17 } })).toEqual(['Mollë snack_pm 0'])
    expect(rows('snack 1 molle', { meals, clock: { hour: 10 } })).toEqual(['Mollë snack_am 0'])
    expect(rows('snack pasdite, 1 molle', { meals, clock: { hour: 10 } })).toEqual(['Mollë snack_pm 0'])
    expect(rows('zemër 1 molle', { meals })).toEqual(['Mollë snack_pm 0'])
    expect(read('zemër pule', { meals }).foods.every((row) => row.meal === null)).toBe(true)
  })
})

describe('sasi të pamundura dhe fjalë të vogla (rishikimi i Valës 17)', () => {
  it('një numër i madh pa njësi është gramë, një numër mesatar pyetet', () => {
    expect(read('200 pule').foods[0]).toMatchObject({ grams: 200, estimated: true })
    expect(read('20 bajame').foods[0]).toMatchObject({ grams: null })
    expect(read('2 bajame').foods[0]).toMatchObject({ grams: null })
    expect(short('30 qershi')).toEqual([expect.stringMatching(/ · 24[56]$/)])
    expect(short('6 vezë')).toEqual(['Vezë · 300'])
  })

  it('përqindja nuk është sasi, dhe një peshë e pamundur nuk është ushqim', () => {
    expect(read('kos grek 5%').foods[0]).toMatchObject({ food: { kind: 'known', ref: 'f1' }, grams: 180 })
    const lifted = read('gjoks 80 kg')
    expect(lifted.foods).toEqual([])
    expect(lifted.notUnderstood).toEqual(['gjoks 80 kg'])
  })

  it('"X me Y" ndahet kur pjata do të shtonte një ushqim të pathënë', () => {
    expect(short('buke me djathe').map((row) => row.split(' · ')[0])).toEqual([expect.stringMatching(/^Bukë/), expect.stringMatching(/^Djathë/)])
    expect(short('veze me djathe').map((row) => row.split(' · ')[0])).toEqual(['Vezë', expect.stringMatching(/^Djathë/)])
    const pasta = read('makarona me salce')
    expect(pasta.foods).toHaveLength(1)
    expect(pasta.notUnderstood).toEqual(['salce'])
    expect(short('byrek me djathe')).toEqual(['Byrek me djathë · 192'])
    expect(short('kos me fruta')).toEqual([expect.stringMatching(/^Kos me fruta/)])
  })

  it('gjalpi, kikirikët dhe bajamet nuk bëhen gjalpë kikiriku', () => {
    const known = [{ ref: 'p1', name: 'Gjalpë kikiriku', per100: MACROS, portion: { label: '1 lugë', grams: 16 } }]
    expect(short('10 g gjalpe', { known })).toEqual(['Gjalpë · 10'])
    expect(short('gjalpe kikiriku', { known })).toEqual(['Gjalpë kikiriku · 16'])
    expect(short('30 g kikirike', { known })).toEqual([expect.stringMatching(/^Kikirikë/)])
    const peanut = [{ ref: 'p1', name: 'Peanut butter', per100: MACROS, portion: { label: '1 tbsp', grams: 16 } }]
    expect(short('2 slices of bread and 10 g butter', { language: 'en', known: peanut })[1]).toMatch(/^Butter/)
  })

  it('një fjalë e vogël ose një mohim nuk zgjedh një ushqim', () => {
    expect(short('ne 8 hengra 2 veze').filter((row) => !row.startsWith('Vezë'))).toEqual([])
    expect(read('vitamine D').foods).toEqual([])
    expect(read('no rice', { language: 'en' }).foods).toEqual([])
    expect(read('pa buke').foods).toEqual([])
    expect(read('bench press 3 sete me 10 nga 60 kg').foods).toEqual([])
  })

  it('kafeja pa sheqer është kafeja e Listës', () => {
    const log = read('një kafe pa sheqer')
    expect(log.foods).toHaveLength(1)
    expect(log.notUnderstood).toEqual([])
  })

  it('feta, kosi dhe burgeri kanë ushqimin e përditshëm', () => {
    expect(short('100 g feta')).toEqual([expect.stringMatching(/^Djathë i bardhë/)])
    expect(short('200 g yoghurt', { language: 'en', known: [] })).toEqual([expect.stringMatching(/^Yogurt, plain/)])
    expect(short('burger', { language: 'en', known: [] })).toEqual([expect.stringMatching(/hamburger/i)])
    // Emri në gjuhën tjetër vlen njësoj.
    expect(short('100 g rice')).toEqual([expect.stringMatching(/^Oriz/)])
  })

  it('kreatina me gramë bëhet doza', () => {
    const supplements = [{ ref: 's1', name: 'Kreatinë', doseGrams: 5 }]
    expect(read('5 g kreatinë', { supplements }).supplements).toMatchObject([{ ref: 's1', amount: 1 }])
    expect(read('10 g kreatinë', { supplements }).supplements).toMatchObject([{ ref: 's1', amount: 2 }])
    expect(read('5 g kreatinë').supplements).toMatchObject([{ ref: 's1', amount: 1 }])
  })

  it('pika e një njësie nuk e ndan sasinë, dhe neni pas numrit nuk numërohet', () => {
    expect(short('200 gr. domate')).toEqual(['Domate · 200'])
    expect(read('1 l. ujë').water).toEqual([{ ml: 1000, day: 0 }])
    expect(short('half an avocado')).toEqual([expect.stringMatching(/ · 100$/)])
    expect(short('1 kanoçe ton')).toHaveLength(1)
  })
})

describe('vaktet e mia: emra të vështirë (rishikimi i Valës 17)', () => {
  const ownMeals = [
    { ref: 'm1', name: 'Vezë dhe bukë' },
    { ref: 'm2', name: 'Kos + mjaltë' },
    { ref: 'm3', name: 'Omëletë me 3 vezë' },
    { ref: 'm4', name: 'Tas me tërshërë' },
    { ref: 'm5', name: 'Mëngjesi im' },
    { ref: 'm6', name: 'Buka ime' },
  ]
  it.each([
    ['vezë dhe bukë', 'm1'], ['kos + mjaltë', 'm2'], ['omëletë me 3 vezë', 'm3'], ['një tas me tërshërë', 'm4'], ['mëngjesi im', 'm5'],
  ])('%s', (text, ref) => {
    const log = read(text, { ownMeals })
    expect(log.ownMeals).toEqual([{ ref, count: 1, meal: null, day: 0 }])
    expect([...log.foods, ...log.notUnderstood]).toEqual([])
  })

  it('brenda një fjalie, me vaktin dhe ushqime të tjera', () => {
    const log = read('në mëngjes vezë dhe bukë, 1 mollë dhe panetone', { ownMeals })
    expect(log.ownMeals).toEqual([{ ref: 'm1', count: 1, meal: 'breakfast_1', day: 0 }])
    expect(log.foods.map((row) => row.meal)).toEqual(['breakfast_1'])
    expect(log.notUnderstood).toEqual(['panetone'])
  })

  it('kreu "Mëngjesi:" nuk është "Mëngjesi im", dhe "3 feta bukë" nuk janë tri herë "Buka ime"', () => {
    const header = read('Mëngjesi:\n3 vezë', { ownMeals })
    expect(header.ownMeals).toEqual([])
    expect(header.foods.map((row) => `${row.grams} ${row.meal}`)).toEqual(['150 breakfast_1'])
    expect(read('3 feta bukë', { ownMeals }).ownMeals).toEqual([])
  })
})

describe('përgjigjja te pyetja për sasinë', () => {
  const slices = [{ label: '1 fetë', grams: 80 }, { label: '2 feta', grams: 160 }]
  it.each([
    ['150 g', 150, ''], ['rreth 150 gram', 150, ''], ['150', 150, ''], ['0,2 kg', 200, ''], ['3 feta', 240, '3 feta'], ['një fetë e gjysmë', 120, 'një fetë e gjysmë'],
  ])('%s', (answer, grams, portion) => expect(answerGrams(answer, slices)).toEqual({ grams, portion }))
  it.each(['nuk e di', 'edhe një mollë', '3', '2 gota', ''])('"%s" nuk është vetëm një sasi', (answer) => expect(answerGrams(answer, slices)).toBeNull())
})

describe('orët e suplementeve si vakte dhe si emra (V198)', () => {
  const supplements = [{ ref: 's1', name: 'C4 Pre workout' }, { ref: 's2', name: 'Proteinë whey' }]
  const change = { supplements, supplementHours: ['pre_workout' as const] }

  it.each(['pre workout', '2 lugë pre workout', 'c4 pre workout', 'dreka 150 g oriz, pre workout', 'pre workout and 200 g domate'])('"%s": suplementi me atë emër nuk humbet', (text) => {
    const log = read(text, change)
    expect(log.supplements.map((row) => row.ref)).toEqual(['s1'])
    expect(log.notUnderstood).toEqual([])
    expect(log.foods.map((row) => row.meal)).toEqual(text.startsWith('dreka') ? ['lunch'] : text.includes('domate') ? [null] : [])
  })

  it('"pre workout dje" mban ditën', () => {
    expect(read('pre workout dje', change).supplements).toEqual([expect.objectContaining({ ref: 's1', day: -1 })])
  })

  it('me ushqim ose suplement tjetër pranë është vakti', () => {
    expect(read('whey pre workout', change).supplements).toEqual([expect.objectContaining({ ref: 's2', meal: 'pre_workout' })])
    expect(read('pre workout 200 g domate', change).foods).toEqual([expect.objectContaining({ grams: 200, meal: 'pre_workout' })])
  })

  it('kreu i një vakti mbetet kreu, edhe kur emri i një suplementi e ka brenda', () => {
    const night = { supplements: [{ ref: 's1', name: 'Kazeinë para gjumit' }, { ref: 's2', name: 'Pre workout' }], supplementHours: ['bedtime' as const, 'pre_workout' as const] }
    for (const text of ['para gjumit, domate 200 g', 'para gjumit:\ndomate 200 g', 'pre workout:\ndomate 200 g']) {
      expect(read(text, night)).toMatchObject({ supplements: [], foods: [{ grams: 200, meal: text.startsWith('pre') ? 'pre_workout' : 'bedtime' }] })
    }
  })

  it('njësoj kur para stërvitjes është vakt i ditës', () => {
    const meals = [...context.meals, { key: 'pre_workout' as const, name: 'Para stërvitjes' }]
    expect(read('dreka 150 g oriz, pre workout', { supplements, meals })).toMatchObject({ foods: [{ meal: 'lunch' }], supplements: [{ ref: 's1' }] })
  })
})

describe('si flet njeriu (V206)', () => {
  const grams = (text: string, change: Partial<FreeTextContext> = {}) => read(text, change).foods.map((row) => row.grams)
  const portion = (name: string, label: RegExp) => catalog.find((food) => food.id === name)!.portions.find((item) => label.test(item.label))!.grams
  const bare = { known: [], supplements: [] }

  it('madhësitë zgjedhin porcionin e Listës dhe nuk e prishin njohjen', () => {
    const large = portion('usda-fdc-173944', /^1 large/)
    const small = portion('usda-fdc-171688', /^1 small/)
    expect(grams('1 banane e madhe', bare)).toEqual([large])
    expect(grams('2 banane të mëdha', bare)).toEqual([2 * large])
    expect(grams('1 mollë e vogël', bare)).toEqual([small])
    expect(grams('large banana', { ...bare, language: 'en' })).toEqual([large])
    expect(grams('1 small apple', { ...bare, language: 'en' })).toEqual([small])
    expect(read('1 banane e mesme', bare).notUnderstood).toEqual([])
    // Pa atë porcion: ai i zakonshëm.
    expect(grams('1 suflaqe e madhe', bare)).toEqual([200])
  })

  it('kopja e përdoruesit e një ushqimi të Listës merr madhësinë nga Lista', () => {
    const known = [{ ref: 'f9', name: 'Banane', per100: MACROS, portion: { label: '1 mesatare', grams: 118 } }]
    expect(read('1 banane e madhe', { known }).foods[0]).toMatchObject({ food: { kind: 'known', ref: 'f9' }, grams: portion('usda-fdc-173944', /^1 large/) })
  })

  it('dorë, grusht, kile', () => {
    expect(grams('një dorë arra', bare)).toEqual(grams('një grusht arra', bare))
    expect(grams('gjysmë kile domate', bare)).toEqual([500])
    expect(grams('një çerek kile domate', bare)).toEqual([250])
    expect(grams('një kilë domate', bare)).toEqual([1000])
    expect(grams('1 kg domate', bare)).toEqual([1000])
    expect(grams('një kile e gjysmë domate', bare)).toEqual([1500])
  })

  it('"kile" si peshë në sete nuk bëhet ushqim', () => {
    for (const text of ['bench 60 kile', 'squat 100 kile', 'bench 3x10 me 60 kile']) expect(read(text).foods).toEqual([])
  })

  it('whey dhe luga e tij: pluhuri i Listës', () => {
    for (const text of ['30 g whey', 'whey protein 30 g', '30 g pluhur proteine', 'proteinë pluhur 30 g']) expect(short(text, bare)).toEqual(['Pluhur proteine (whey) · 30'])
    for (const text of ['1 scoop whey', 'një lugë matëse whey', '1 matës whey', '1 lugë whey']) expect(grams(text, bare)).toEqual([32])
    expect(grams('2 scoops of whey', { ...bare, language: 'en' })).toEqual([64])
  })

  it('whey te suplementi i përdoruesit kur ka, edhe me orë (V198)', () => {
    const supplements = [{ ref: 's9', name: 'Pluhur proteine', doseGrams: 32 }]
    expect(read('1 scoop whey', { supplements }).supplements).toEqual([{ ref: 's9', amount: 1, meal: null, day: 0 }])
    expect(read('64 g whey', { supplements }).supplements).toEqual([{ ref: 's9', amount: 2, meal: null, day: 0 }])
    expect(read('whey para gjumit', { supplements })).toMatchObject({ supplements: [{ ref: 's9', meal: 'bedtime' }], foods: [], notUnderstood: [] })
  })

  it('çdo ID e emrave të përditshëm gjendet te të zakonshmet', () => {
    const ids = new Set(catalog.map((food) => food.id))
    expect(EVERYDAY.flatMap(([, id]) => (id && !ids.has(id) ? [id] : []))).toEqual([])
  })

  it.each([
    ['tranguj', 'Kastravec'], ['1 trangull', 'Kastravec'], ['1 birrë', 'Birrë'], ['30 g kaçkavall', 'Djathë gauda'], ['nutella', 'Krem lajthie me çokollatë'],
    ['30 g rrush i thatë', 'Stafidhe'], ['200 g fileto pule', 'Gjoks pule pa lëkurë, i pjekur'], ['100 g perime', 'Perime të përziera, të ngrira, të ziera'],
    ['sanduiç me pulë', 'Sandviç me pulë'], ['1 sanduiç me proshutë', 'Sandviç me proshutë dhe djathë'], ['sanduiç me vezë', 'Sandviç me vezë, në bukë të bardhë'],
    ['1 gjevrek', 'Bagel'], ['50 g salcë kosi', 'Krem kosi'], ['1 kos frutash', 'Kos me fruta'], ['1 gotë ajran', 'Dhallë (ajran)'], ['30 g kornfleiks', 'Kornfleks'],
    ['50 g djathë', 'Djathë i bardhë (feta)'], ['1 fetë bukë e zezë', 'Bukë integrale'],
  ])('fjala e përditshme "%s" është %s', (said, name) => {
    const log = read(said, bare)
    expect(log.notUnderstood).toEqual([])
    expect(log.foods.map((row) => row.name)).toEqual([name])
  })

  it.each([
    ['1 steak', 'usda-fdc-173050'], ['fries', 'usda-fdc-2709456'], ['chips', 'usda-fdc-2709456'], ['30 g crisps', 'usda-fdc-169677'], ['50 g cheese', 'usda-fdc-328637'], ['1 beer', 'usda-fdc-168746'],
    ['chicken fillet', 'usda-fdc-171477'], ['tuna salad', 'usda-fdc-175160'], ['1 cappuccino', 'usda-fdc-2710472'], ['1 latte', 'usda-fdc-2710386'], ['scrambled eggs', 'usda-fdc-172187'], ['100 g shrimp', 'usda-fdc-175180'],
    ['salad', 'usda-fdc-2709822'], ['ham sandwich', 'usda-fdc-2706965'], ['cornflakes', 'usda-fdc-2708453'],
  ])('fjala e përditshme anglisht "%s"', (said, id) => {
    const log = read(said, { ...bare, language: 'en' })
    expect(log.notUnderstood).toEqual([])
    expect(log.foods.map((row) => (row.food.kind === 'catalog' ? row.food.food.id : row.name))).toEqual([id])
  })

  it('djathi i përdoruesit mbetet i pari kur ka këtë emër', () => {
    const cheese = (ref: string, name: string) => ({ ref, name, per100: MACROS, portion: { label: '1 fetë', grams: 21 } })
    const pick = (text: string, name: string) => read(text, { ...bare, known: [cheese('d', name)] }).foods.map((row) => (row.food.kind === 'known' ? row.food.ref : row.name))
    expect(pick('50 g djathë', 'Djathë i bardhë')).toEqual(['d'])
    expect(pick('2 feta djathë', 'Djathë amerikan me pak yndyrë')).toEqual(['d'])
    expect(pick('50 g cheese', 'American cheese')).toEqual(['d'])
    // Një pjatë me djathë nuk është djathë.
    expect(pick('50 g djathë', 'Byrek me djathë')).toEqual(['Djathë i bardhë (feta)'])
  })

  it('"sanduiç" pa thënë me çfarë nuk hamendësohet', () => {
    expect(read('sanduiç', bare)).toMatchObject({ foods: [], notUnderstood: ['sanduiç'] })
    expect(read('sanduiç me ton', bare).foods.map((row) => row.name)).toEqual(['Ton i konservuar në ujë'])
    const known = [{ ref: 's', name: 'Sanduiç', per100: MACROS, portion: { label: '1 copë', grams: 180 } }]
    expect(read('1 sandviç', { ...bare, known }).foods.map((row) => row.food)).toEqual([{ kind: 'known', ref: 's' }])
  })

  it('një shishe dhe një pint kanë një masë të zakonshme, si vlerësim', () => {
    expect(read('1 shishe ujë', bare).water).toEqual([{ ml: 500, day: 0 }])
    expect(read('1 shishe birrë', bare).foods).toEqual([expect.objectContaining({ name: 'Birrë', grams: 500, estimated: true })])
    expect(read('1 pint of beer', { ...bare, language: 'en' }).foods).toEqual([expect.objectContaining({ grams: 568, estimated: true })])
  })

  it('vezët e skuqura me bukë nuk janë bukë e skuqur me vezë', () => {
    expect(short('2 vezë të skuqura me bukë', bare).map((row) => row.split(' · ')[0])).toEqual(['Vezë e skuqur', expect.stringMatching(/^Bukë/)])
    expect(short('bukë e skuqur me vezë', bare).map((row) => row.split(' · ')[0])).toEqual(['Bukë e skuqur me vezë (french toast)'])
    expect(short('oriz me pulë', bare).map((row) => row.split(' · ')[0])).toEqual(['Pulë me oriz'])
  })

  it('sufllaqe', () => {
    expect(short('1 suflaqe', bare)).toEqual(['Sufllaqe me gjiro · 200'])
    expect(short('2 sufllaqe', bare)).toEqual(['Sufllaqe me gjiro · 400'])
  })

  it('shembujt pa server lexohen të tërë në telefon, në të dyja gjuhët', () => {
    for (const [language, texts] of [['sq', ['30 g whey dhe 1 banane e madhe', '200 g pulë dhe 150 g oriz në drekë']], ['en', ['30 g whey and 1 large banana', '200 g chicken and 150 g rice for lunch']]] as const) {
      for (const text of texts) {
        const log = read(text, { ...bare, language })
        expect(log.notUnderstood).toEqual([])
        expect(log.foods).toHaveLength(2)
      }
    }
  })
})

describe('fusha "Çfarë hëngre?": kutia apo kërkimi (V206)', () => {
  it.each(['2 vezë dhe 1 domate', '2 eggs and 1 tomato', 'vezë, bukë', 'kos + mjaltë', '200 g pulë', 'dy vezë', 'two eggs', 'banane e madhe', 'small banana', 'ujë', 'water', 'kreatinë', 'creatine', 'një gotë qumësht', 'vezë në mëngjes', 'eggs for breakfast', 'bench 60 kg x 10', 'sa proteinë më mbetet?', 'byrek me djathë'])('%s te kutia', (text) => expect(readsInBox(text)).toBe(true))
  it.each(['vezë', 'eggs', 'byrek', 'chicken breast', 'kos grek 5%', 'zemër pule', 'darka', ''])('"%s" te kërkimi', (text) => expect(readsInBox(text)).toBe(false))
  it('një suplement i përdoruesit', () => expect(readsInBox('ashwagandha', ['Ashwagandha'])).toBe(true))
  it('setet dhe pyetjet presin serverin; ushqimi jo', () => {
    for (const text of ['Bench 60 kg × 10, tri sete', 'Sa proteinë më mbetet sot?', 'sa kalori kam ngrënë', 'how much protein is left']) expect(waitsForServer(text)).toBe(true)
    for (const text of ['gjysmë kile mish', '30g whey']) expect(waitsForServer(text)).toBe(false)
  })
})

describe('gjetjet e rishikimit të Valës 23', () => {
  const en = { language: 'en', known: [] } as const

  it.each([
    'kos me mjaltë', 'bukë me gjalpë', 'kafe me qumësht', 'hëngra byrek', 'mora kos', 'pata supë', 'omëletë me djathë', 'yogurt with honey', 'had yoghurt', 'I had pizza',
  ])('"%s" lexohet te kutia, jo te një kërkim bosh', (text) => expect(readsInBox(text)).toBe(true))

  it('një emër i vetëm pa folje dhe pa "me" mbetet te kërkimi', () => {
    for (const text of ['byrek', 'mollë', 'gjoks pule', 'metro', 'withania']) expect(readsInBox(text), text).toBe(false)
  })

  it('"Kërko te ushqimet" merr emrin pa sasi, njësi, madhësi, vakt dhe folje', () => {
    expect(foodQuery('200 g peshk')).toBe('peshk')
    expect(foodQuery('gjysmë kile mish')).toBe('mish')
    expect(foodQuery('hëngra 2 byrekë të mëdhenj në darkë')).toBe('byrekë')
    expect(foodQuery('1 tas supë dhe 2 zgjurla')).toBe('supë')
    expect(foodQuery('200 g')).toBe('200 g')
    expect(foodQuery('gjoks pule')).toBe('gjoks pule')
  })

  it('"2 scoops whey" me dozë prej 2 lugësh është një dozë', () => {
    const supplements = [{ ref: 's9', name: 'Whey Gold', scoopsPerDose: 2 }]
    expect(read('2 scoops whey', { ...en, supplements }).supplements.map((row) => row.amount)).toEqual([1])
    expect(read('1 scoop whey', { ...en, supplements }).supplements.map((row) => row.amount)).toEqual([0.5])
    expect(read('2 lugë whey', { supplements }).supplements.map((row) => row.amount)).toEqual([1])
    expect(read('2 whey', { supplements }).supplements.map((row) => row.amount)).toEqual([2])
  })

  it('lugët e gjellës nuk janë lugë matëse', () => {
    expect(short('2 lugë gjelle pluhur proteine', { supplements: [] })).toEqual(['Pluhur proteine (whey) · 30'])
    expect(read('2 tbsp protein powder', { ...en, supplements: [] }).foods[0].grams).toBe(30)
    expect(read('1 lugë whey', { supplements: [] }).foods[0].grams).toBe(32)
  })

  it('madhësia merr porcionin e Listës edhe kur ushqimi i planit ka emër tjetër', () => {
    const known = (name: string, catalogId: string | null) => [{ ref: 'k', name, catalogId, per100: MACROS, portion: { label: '1 copë', grams: 118 } }]
    expect(read('1 small banana', { language: 'en', known: known('Banana', 'usda-fdc-173944') }).foods[0]).toMatchObject({ food: { ref: 'k' }, grams: 101, estimated: false })
    expect(read('1 small egg', { language: 'en', known: known('Egg', 'usda-fdc-171287') }).foods[0]).toMatchObject({ grams: 38 })
    // Pa lidhje me Listën nuk ka porcion për madhësinë: sasia shënohet si vlerësim.
    expect(read('1 small banana', { language: 'en', known: known('Banana', null) }).foods[0]).toMatchObject({ food: { ref: 'k' }, estimated: true })
  })

  it('"1 large potato" është patate, jo patate të skuqura; "tomato" jo salcë', () => {
    expect(read('1 large potato', en).foods[0].name).toMatch(/^Potatoes, baked/)
    expect(read('1 large tomato', en).foods[0]).toMatchObject({ name: expect.stringMatching(/^Tomatoes, red/), grams: 182 })
  })

  it('luga e vogël është luga e çajit', () => {
    expect(short('një lugë e vogël vaj ulliri')).toEqual(['Vaj ulliri · 5'])
    expect(short('2 lugë të vogla mjaltë')).toEqual([expect.stringMatching(/^Mjaltë · 1[0-4]$/)])
    expect(read('a small spoon of olive oil', en).foods[0].grams).toBe(5)
    expect(read('1 tsp olive oil', en).foods[0].grams).toBe(5)
  })

  it('përgjigjja "2 lugë" vlen për porcionin "1 lugë gjelle"', () => {
    expect(answerGrams('2 lugë', [{ label: '1 lugë gjelle', grams: 14 }])).toEqual({ grams: 28, portion: '2 lugë' })
  })
})

describe('"me" dhe "with": pjata e tëra para ndarjes', () => {
  const bare = { known: [], supplements: [] }
  const en = { ...bare, language: 'en' } as const
  const names = (text: string, change: Partial<FreeTextContext> = bare) => read(text, change).foods.map((row) => row.name)

  it.each([
    ['lakror me hithra', 'Lakror me miell misri dhe hithra'],
    ['sandviç me proshutë', 'Sandviç me proshutë dhe djathë'],
    ['tarator me kos', 'Tarator me kos dhe kastravec'],
    ['sarma me oriz', 'Sarma me mish dhe oriz'],
    ['pispili me presh', 'Pispili me spinaq dhe presh'],
    ['tërshërë me qumësht', 'Tërshërë e gatuar me qumësht'],
  ])('"%s" është një pjatë, me sasi të vlerësuar', (said, name) => {
    const log = read(said, bare)
    expect(log.foods.map((row) => [row.name, row.estimated])).toEqual([[name, true]])
    expect(log.notUnderstood).toEqual([])
  })

  it('"mish me patate" nuk e humbet mishin', () => {
    expect(names('mish me patate')).toEqual([expect.stringMatching(/^Mish .* me patate$/)])
  })

  it('anglisht', () => {
    expect(names('macaroni with cheese', en)).toEqual(['Macaroni or noodles with cheese'])
    expect(names('chicken with rice', en)).toEqual(['Chicken with rice'])
  })

  it('ushqimi yt me "me"', () => {
    const known = [{ ref: 'k', name: 'Byrek me kungull', per100: MACROS, portion: { label: '1 copë', grams: 150 } }]
    expect(read('byrek me kungull', { ...bare, known }).foods.map((row) => row.food)).toEqual([{ kind: 'known', ref: 'k' }])
  })

  it('emri i përbërë vlen vetëm me kokën e duhur', () => {
    expect(names('kafe me sheqer')).toEqual([expect.not.stringMatching(/^Sheqer/), expect.stringMatching(/^Sheqer/)])
    expect(names('oats with milk', en)).toHaveLength(2)
    expect(names('oats with milk', en)).not.toContain('Oat milk')
    expect(names('supë me perime')).toEqual(['Supë perimesh'])
    const known = [{ ref: 'v', name: 'Vegetable soup', per100: MACROS, portion: null }]
    expect(names('soup with vegetables', { ...en, known })).toEqual(['Vegetable soup'])
  })

  it('përshkrimi pas presjes nuk e bën pjatë', () => {
    expect(names('bread with milk', en)).toHaveLength(2)
  })

  it('i njëjti ushqim nga të dyja anët shkruhet një herë', () => {
    const known = [{ ref: 'k', name: 'Byrek', per100: MACROS, portion: { label: '1 copë', grams: 150 } }]
    expect(read('byrek me byrek', { ...bare, known }).foods).toHaveLength(1)
  })

  it('anët me sasinë e vet mbeten dy ushqime', () => {
    expect(names('byrek me dy vezë')).toHaveLength(2)
    expect(names('bukë me djathë')).toHaveLength(2)
  })

  it('joinedOnly: vetëm kur "me" është arsyeja e vetme', () => {
    for (const text of ['lakror me hithra', 'soup with rice', 'kafe me sheqer']) expect(joinedOnly(text), text).toBe(true)
    for (const text of ['byrek', 'hëngra byrek me djathë', '2 vezë me djathë', 'byrek me djathë dje', 'whey me qumësht', 'bukë me djathë dhe kos']) expect(joinedOnly(text), text).toBe(false)
  })
})

describe('foljet, lugët dhe kërkimi nga teksti', () => {
  it.each(['kam pirë kafe', 'kam pirë qumësht', 'po pi kafe', 'I drunk coffee', 'kemi ngrënë byrek', 'kishim ngrënë byrek'])('"%s" lexohet te kutia', (text) => {
    expect(readsInBox(text)).toBe(true)
    const log = read(text, { known: [], language: text.startsWith('I ') ? 'en' : 'sq' })
    expect(log.foods).toHaveLength(1)
    expect(log.notUnderstood).toEqual([])
  })

  it('porcioni i ruajtur "1 lugë gjelle" njihet', () => {
    const known = [{ ref: 'h', name: 'Mjaltë', per100: MACROS, portion: { label: '1 lugë gjelle', grams: 21 } }]
    for (const text of ['1 lugë gjelle mjaltë', '1 lugë supe mjaltë', '1 lugë mjaltë']) expect(read(text, { known }).foods.map((row) => row.grams), text).toEqual([21])
    const tea = [{ ...known[0], portion: { label: '1 lugë çaji', grams: 7 } }]
    expect(read('1 lugë gjelle mjaltë', { known: tea }).foods[0].grams).toBe(15)
  })

  it('luga e gjellës e pluhurit është 15 g, e çajit 5 g, e kthyer në doza', () => {
    const supplements = [{ ref: 's9', name: 'Whey Gold', scoopsPerDose: 2, doseGrams: 60 }]
    const amounts = (text: string, language: 'sq' | 'en' = 'sq') => read(text, { language, known: [], supplements }).supplements.map((row) => row.amount)
    expect(amounts('2 lugë gjelle whey')).toEqual([0.5])
    expect(amounts('2 tbsp whey', 'en')).toEqual([0.5])
    expect(amounts('6 lugë çaji whey')).toEqual([0.5])
    expect(amounts('2 lugë whey')).toEqual([1])
  })

  it.each([
    ['1 shishe birrë', 'birrë'],
    ['1 pako biskota', 'biskota'],
    ['a pint of beer', 'beer'],
    ['supë me mish', 'supë'],
    ['200 g peshk i skarës', 'peshk skarës'],
  ])('foodQuery("%s") = "%s"', (text, query) => expect(foodQuery(text)).toBe(query))

  it('foodQueries: emri i plotë, ana e parë, fjala e parë', () => {
    expect(foodQueries('supë me mish')).toEqual(['supë me mish', 'supë'])
    expect(foodQueries('200 g peshk i skarës')).toEqual(['peshk skarës', 'peshk'])
    expect(foodQueries('vezë')).toEqual(['vezë'])
  })
})

describe('pjata me "me": raste që nuk lexohen më keq se më parë', () => {
  const bare = { known: [], supplements: [] }
  const names = (text: string, language: 'sq' | 'en' = 'sq') => read(text, { ...bare, language }).foods.map((row) => row.name)

  it('buka me diçka mbetet dy ushqime kur emri ka më shumë se ç\'u tha', () => {
    expect(names('bukë me vezë')).toHaveLength(2)
    expect(names('bukë me hudhër')).toEqual(['Bukë me hudhër'])
  })

  it('pjata me po ato fjalë në radhë tjetër, pas asaj me radhën e thënë', () => {
    expect(names('oriz me pulë')).toEqual(['Pulë me oriz'])
    expect(names('rice with chicken', 'en')).toEqual(['Chicken with rice'])
    expect(names('qumësht me çokollatë')).toEqual(['Qumësht me çokollatë'])
    expect(names('çokollatë me qumësht')).toEqual(['Çokollatë me qumësht'])
  })
})

describe('rishikimi i pjatave me "me"', () => {
  const bare = { known: [], supplements: [] }
  const en = { ...bare, language: 'en' } as const
  const names = (text: string, change: Partial<FreeTextContext> = bare) => read(text, change).foods.map((row) => row.name)

  it.each([
    ['tost me proshutë dhe djathë', 'Tost me proshutë dhe djathë'],
    ['sarma me mish dhe oriz', 'Sarma me mish dhe oriz'],
    ['lakror me miell misri dhe hithra', 'Lakror me miell misri dhe hithra'],
    ['sallatë me ton dhe majonezë', 'Sallatë me ton dhe majonezë'],
    ['2 tost me proshutë dhe djathë në mëngjes', 'Tost me proshutë dhe djathë'],
  ])('"%s": "dhe" brenda emrit të pjatës nuk e numëron dy herë', (said, name) => {
    const log = read(said, bare)
    expect(log.foods.map((row) => row.name)).toEqual([name])
    expect(log.notUnderstood).toEqual([])
  })

  it('"dhe" para një sasie tjetër mbetet ndarës', () => {
    expect(names('tost me proshutë dhe 2 vezë')).toHaveLength(3)
    expect(names('byrek me spinaq dhe djathë')).toHaveLength(2)
  })

  it.each(['sallatë me domate', '1 sallatë me domate', '2 tost me djathë', 'tost me djathë në mëngjes'])('"%s" nuk shton ushqime që nuk u thanë', (said) => {
    const found = names(said)
    expect(found).toHaveLength(2)
    expect(found.join(' ')).not.toMatch(/shqiptare|proshutë/)
  })

  it('një fjalë që saktëson atë që u tha, ose kllapat, nuk janë ushqim i shtuar', () => {
    expect(names('bamje me mish')).toEqual(['Bamje me mish qengji'])
    expect(names('patate me djathë')).toEqual(['Patate me djathë në furrë (au gratin)'])
  })

  it('anglisht koka është para "with": pula me vezë nuk është supë', () => {
    for (const text of ['200 g chicken with eggs', '150 g chicken with lemon', 'chicken with eggs', '1 cereal with fruit']) {
      const found = names(text, en)
      expect(found, text).toHaveLength(2)
      expect(found.join(' '), text).not.toMatch(/soup|bar/i)
    }
  })

  it('"buk" pa ë mbetet bukë', () => {
    for (const text of ['1 fetë buk me vez', '2 feta buk me vezë', 'hëngra buk me vez']) expect(names(text), text).toHaveLength(2)
  })

  it('ushqimi "vetëm me emrin e plotë" nuk zë vendin e ushqimit bazë', () => {
    const known = [
      { ref: 'a', name: 'Pulë me oriz', per100: MACROS, portion: null, whole: true },
      { ref: 'b', name: 'Kafe latte', per100: MACROS, portion: null, whole: true },
      { ref: 'c', name: 'Pulë me perime', per100: MACROS, portion: null, whole: true },
    ]
    for (const text of ['200 g pulë', '150 g oriz', '1 kafe']) expect(read(text, { ...bare, known }).foods[0].food.kind, text).toBe('catalog')
    for (const text of ['200 g pulë me oriz', '1 kafe latte']) expect(read(text, { ...bare, known }).foods.map((row) => row.food.kind), text).toEqual(['known'])
  })
})

describe('fjalët e përditshme (V248)', () => {
  const own = (name: string) => ({ ref: 'd1', name, per100: MACROS, portion: { label: '1 porcion', grams: 442 }, lastGrams: 442 })

  it.each([
    ['pulë', 'Pulë me oriz', 'usda-fdc-171477'],
    ['makarona', 'Makarona me djathë', 'usda-fdc-169737'],
    ['kos', 'Kos me mjaltë', null],
    ['oriz', 'Oriz me pulë', null],
  ])('një fjalë e vetme "%s" nuk bëhet "%s"', (word, dish, id) => {
    for (const known of [[], [own(dish)]]) {
      const [row] = read(`200 g ${word}`, { known }).foods
      expect(row.food.kind, word).toBe('catalog')
      expect(row.name, word).not.toMatch(/ me /)
      if (id) expect(row.food).toMatchObject({ food: { id } })
      expect(read(`hëngra ${word}`, { known }).foods[0].food.kind).toBe('catalog')
    }
  })

  it('pjata fiton kur thuhet edhe pjesa e dytë', () => {
    const known = [own('Pulë me oriz')]
    for (const text of ['pulë me oriz', '300 g pulë me oriz', 'pulë oriz']) expect(read(text, { known }).foods.map((row) => row.name), text).toEqual(['Pulë me oriz'])
    expect(short('200 g pulë me 150 g oriz', { known })).toEqual(['Gjoks pule pa lëkurë, i pjekur · 200', expect.stringMatching(/^Oriz.* · 150$/)])
  })

  it('pjata fiton kur nuk ka asgjë tjetër; "me lëkurë" nuk është pjesë e dytë', () => {
    expect(read('sanduiç', { known: [own('Sanduiç me proshutë')] }).foods[0].name).toBe('Sanduiç me proshutë')
    expect(read('mish', { known: [own('Bamje me mish')] }).foods).toEqual([])
    expect(read('200 g gjoks', { known: [own('Gjoks me lëkurë')] }).foods[0].name).toBe('Gjoks me lëkurë')
  })
})

describe('pica dhe gota (V248)', () => {
  const SIZES = [{ label: '1 fetë', grams: 81 }, { label: 'gjysma', grams: 226 }, { label: 'e tëra', grams: 452 }]
  it.each(['një pice', 'hëngra pica', 'pica'])('"%s" pyet sa', (text) => {
    const [row] = read(text).foods
    expect(row.name).toMatch(/^Pica/)
    expect(row.grams).toBeNull()
    expect(row.options).toEqual(SIZES)
  })
  it('anglisht njësoj', () => expect(read('one pizza', { language: 'en' }).foods[0].options.map((option) => option.label)).toEqual(['1 slice', 'half', 'whole']))
  it('me fetë ose me gramë nuk pyet', () => {
    expect(short('2 feta pice')).toEqual([expect.stringMatching(/ · 162$/)])
    expect(short('1 fetë pica')).toEqual([expect.stringMatching(/ · 81$/)])
    expect(short('300 g pica')).toEqual([expect.stringMatching(/ · 300$/)])
  })
  it('disa pica: feta ose të tëra', () => expect(read('2 pica').foods[0].options).toEqual([{ label: '2 feta', grams: 162 }, { label: '2 të tëra', grams: 904 }]))
  it('përgjigjja me fjalë', () => {
    expect(answerGrams('e tëra', SIZES)).toEqual({ grams: 452, portion: 'e tëra' })
    expect(answerGrams('gjysmë', SIZES)).toEqual({ grams: 226, portion: 'gjysma' })
    expect(answerGrams('2 feta', SIZES)).toEqual({ grams: 162, portion: '2 feta' })
    expect(answerGrams('gjysmë pule', SIZES)).toBeNull()
  })

  it('picë pa porcion të vetin: e tëra rreth 400 g, jo tetë fetë 100 g', () => {
    expect(read('picë me proshutë').foods[0].options).toEqual([{ label: '1 fetë', grams: 50 }, { label: 'gjysma', grams: 200 }, { label: 'e tëra', grams: 400 }])
  })

  it.each(['gjysmë pice', '1/2 picë', '0,5 pica'])('"%s": sasia u tha, nuk pyetet', (text) => expect(read(text).foods[0]).toMatchObject({ grams: 226, portion: 'gjysma', options: [] }))
  it('anglisht "half pizza" dhe "a quarter pizza"', () => {
    expect(read('half pizza', { language: 'en' }).foods[0]).toMatchObject({ grams: 226, portion: 'half' })
    expect(read('a quarter pizza', { language: 'en' }).foods[0]).toMatchObject({ grams: 113 })
  })

  it.each([['një picë e tërë', 452], ['e gjithë pica', 452], ['pica e tërë', 452], ['2 pica të tëra', 904]])('"%s" është %d g', (text, grams) => {
    const log = read(text)
    expect(log.notUnderstood).toEqual([])
    expect(log.foods[0]).toMatchObject({ grams, options: [] })
    expect(readsInBox(text)).toBe(true)
  })
  it('"a whole pizza" lexohet; "whole" nuk prek ushqimet e tjera', () => {
    expect(read('a whole pizza', { language: 'en' }).foods[0].grams).toBe(452)
    expect(read('një mollë e tërë').notUnderstood).toEqual(['një mollë e tërë'])
    expect(readsInBox('whole milk')).toBe(false)
  })

  it('përgjigjja "gjysmën" dhe "të tërën"', () => {
    expect(answerGrams('gjysmën', SIZES)).toEqual({ grams: 226, portion: 'gjysma' })
    expect(answerGrams('të tërën', SIZES)).toEqual({ grams: 452, portion: 'e tëra' })
    expect(answerGrams('e gjithë', SIZES)).toEqual({ grams: 452, portion: 'e tëra' })
  })

  it.each([['a glass of wine', 147], ['wine', null], ['2 glasses of wine', 294], ['a glass of red wine', 147], ['a glass of white wine', 147]])('anglisht "%s" është verë tavoline', (text, grams) => {
    const [row] = read(text, { language: 'en' }).foods
    expect(row.name).toMatch(/wine, table/)
    if (grams) expect(row.grams).toBe(grams)
  })

  it('gota e rakisë është 42 g, ajo e verës 147 g', () => {
    expect(short('një gotë raki')).toEqual([expect.stringMatching(/ · 42$/)])
    expect(short('2 raki')).toEqual([expect.stringMatching(/ · 84$/)])
    expect(read('a glass of vodka', { language: 'en' }).foods[0].grams).toBe(42)
    expect(short('1 gotë verë të kuqe')).toEqual([expect.stringMatching(/ · 147$/)])
    expect(short('2 gota verë të bardhë')).toEqual([expect.stringMatching(/ · 294$/)])
    expect(short('1 gotë birrë')).toEqual([expect.stringMatching(/ · 250$/)])
    expect(short('1 gotë qumësht')).toEqual([expect.stringMatching(/ · 244$/)])
  })
})

// Lista me emrat shqip të V257: të njëjtat ushqime të rralla që dikur kishin vetëm anglisht.
describe('ushqimet jashtë të zakonshmeve me emër shqip (V257)', () => {
  let whole: CatalogFood[]
  beforeAll(async () => {
    const { default: rest } = await import('@/catalog/data/foods-rest.json')
    whole = [...catalog, ...decodeFile(rest as unknown as CatalogFile)]
  })
  const names = (text: string) => read(text, { catalog: whole }).foods.map((row) => row.name)

  it.each([
    ['supë domatesh', 'Supë domateje'],
    ['spageti bolonjeze', 'Spageti bolonjeze'],
    ['mish derri', 'Mish derri, i gatuar'],
    ['pica margarita', 'Pica margarita'],
  ])('"%s" gjendet: %s', (text, name) => expect(names(text)[0]).toMatch(new RegExp(`^${name}`)))

  it.each([
    ['raki', 'Raki ose vodka (40% alkool)'],
    ['qumësht', 'Qumësht i plotë'],
    ['çaj', 'Çaj i zi, i përgatitur'],
    ['patate të ziera', 'Patate, e zier'],
    ['sarma', 'Sarma me mish dhe oriz'],
    ['oriz me pulë', 'Pulë me oriz'],
  ])('"%s" mbetet i zakonshmi: %s', (text, name) => expect(names(text)).toEqual([name]))
})

describe('sasia pas "X me Y" i takon gjithë pjatës (V259a)', () => {
  const tave = { ref: 'd1', name: 'Tavë me pulë', per100: MACROS, portion: { label: '1 porcion', grams: 500 }, lastGrams: 500 }
  const known = [tave]
  const rows = (text: string, change: Partial<FreeTextContext> = {}) => read(text, { known, ...change }).foods.map((row) => `${row.name} · ${row.grams}`)

  it.each([
    ['tavë me pulë 300 g', 300],
    ['tavë me pulë 300g', 300],
    ['tavë me pulë 300', 300],
    ['tavë me pulë 1,5 porcione', 750],
    ['tavë me pulë gjysmë porcioni', 250],
    ['hëngra tavë me pulë 300 g në drekë', 300],
  ])('"%s" është një rresht', (text, grams) => {
    expect(rows(text)).toEqual([`Tavë me pulë · ${grams}`])
  })

  it('me ushqimet e Listës, shqip dhe anglisht', () => {
    expect(read('makarona me djathë 250 g').foods.map((row) => [row.name, row.grams])).toEqual([['Makarona me djathë', 250]])
    expect(read('tavë me pulë 1,5 portions', { language: 'en', known }).foods.map((row) => row.grams)).toEqual([750])
  })

  it('"tost me proshutë dhe djathë 200 g" mbetet një emër', () => {
    const own = [{ ref: 't1', name: 'Tost me proshutë dhe djathë', per100: MACROS, portion: null }]
    expect(rows('tost me proshutë dhe djathë 200 g', { known: own })).toEqual(['Tost me proshutë dhe djathë · 200'])
  })

  it('kur pjata nuk gjendet, sasia mbetet te ushqimi i fundit', () => {
    expect(rows('bukë me gjalpë 10 g', { known: [] })).toEqual([expect.stringMatching(/^Bukë.* · \d+$/), expect.stringMatching(/^Gjalpë.* · 10$/)])
    expect(rows('kos me mjaltë 20 g', { known: [] }).length).toBe(2)
  })

  it('fjalët e përdoruesit mbeten siç u thanë', () => {
    expect(read('tavë me pulë 300 g', { known }).foods[0].said).toBe('tavë me pulë 300 g')
  })
})

describe('format e porcionit (V259a)', () => {
  const known = [{ ref: 'd1', name: 'Tavë me pulë', per100: MACROS, portion: { label: '1 porcion', grams: 500 } }]
  it.each(['gjysmë porcioni', 'gjysmë porcionit', 'gjysmë racioni'])('"%s oriz" si "gjysmë porcion oriz"', (amount) => {
    const same = short('gjysmë porcion oriz')
    expect(short(`${amount} oriz`)).toEqual(same)
    expect(read(`${amount} oriz`).notUnderstood).toEqual([])
  })
  it('"gjysmë porcioni tavë me pulë" dhe "një çerek porcioni"', () => {
    expect(short('gjysmë porcioni tavë me pulë', { known })).toEqual(['Tavë me pulë · 250'])
    expect(short('një çerek porcioni tavë me pulë', { known })).toEqual(['Tavë me pulë · 125'])
    expect(read('gjysmë porcioni tavë me pulë', { known }).notUnderstood).toEqual([])
  })
  it.each(['gjysmë filxhani qumësht', 'gjysmë grushti bajame', 'gjysmë tasi oriz', 'gjysmë shisheje ujë'])('"%s" lexohet', (text) => {
    expect(read(text).notUnderstood).toEqual([])
  })
})

describe('përbërësit e gatimit lexohen të pagatuar (V259b)', () => {
  let whole: CatalogFood[]
  beforeAll(async () => {
    const { default: rest } = await import('@/catalog/data/foods-rest.json')
    whole = [...catalog, ...decodeFile(rest as unknown as CatalogFile)]
  })
  const pot = (text: string, change: Partial<FreeTextContext> = {}) => read(text, { catalog: whole, known: [], supplements: [], meals: [], ingredients: true, ...change }).foods
  const ids = (text: string, change: Partial<FreeTextContext> = {}) => pot(text, change).map((row) => (row.food.kind === 'catalog' ? row.food.food.id : row.food.ref))

  it('rasti i kontrollit: 800 g pulë, 400 g oriz, 2 qepë, 3 lugë vaj', () => {
    const rows = pot('800 g gjoks pule, 400 g oriz, 2 qepë, 3 lugë vaj ulliri')
    expect(rows.map((row) => row.name)).toEqual(['Gjoks pule pa lëkurë, i pagatuar', 'Oriz i bardhë, i pagatuar', 'Qepë', expect.stringMatching(/^Vaj ulliri/)])
    const kcal = rows.reduce((sum, row) => sum + (row.per100.kcal * row.grams!) / 100, 0)
    expect(kcal).toBeGreaterThan(2700)
    expect(kcal).toBeLessThan(2950)
  })

  it.each([
    ['500 g pulë', 'usda-fdc-2646170'],
    ['500 g oriz', 'usda-fdc-2512381'],
    ['300 g makarona', 'usda-fdc-169736'],
    ['500 g fasule', 'usda-fdc-175202'],
    ['500 g mish i bluar', 'usda-fdc-2514744'],
    ['500 g patate', 'usda-fdc-170026'],
    ['2 speca', 'usda-fdc-170108'],
    ['200 g thjerrëza', 'usda-fdc-172420'],
    ['500 g gjel deti', 'usda-fdc-171098'],
    ['500 g mish gjeli deti', 'usda-fdc-171098'],
    ['500 g gjoks gjeli deti', 'usda-fdc-171098'],
    ['500 g kofshë pule', 'usda-fdc-2727567'],
    ['500 g kërci pule', 'usda-fdc-172373'],
    ['500 g rosë', 'usda-fdc-172408'],
    ['500 g mish lepuri', 'ciqual-34001'],
    ['500 g mish qingji', 'livsmedelsverket-5067'],
    ['200 g fasule të zeza', 'usda-fdc-173734'],
    ['200 g groshë', 'usda-fdc-175202'],
    ['200 g sojë', 'usda-fdc-174270'],
    ['500 g karrota', 'usda-fdc-170393'],
  ])('shqip "%s"', (text, id) => expect(ids(text)).toEqual([id]))

  it.each([
    ['500 g chicken', 'usda-fdc-2646170'],
    ['500 g rice', 'usda-fdc-2512381'],
    ['300 g pasta', 'usda-fdc-169736'],
    ['500 g beans', 'usda-fdc-175202'],
    ['500 g minced beef', 'usda-fdc-2514744'],
    ['500 g potatoes', 'usda-fdc-170026'],
    ['2 peppers', 'usda-fdc-170108'],
    ['200 g lentils', 'usda-fdc-172420'],
    ['500 g turkey', 'usda-fdc-171098'],
    ['500 g turkey breast', 'usda-fdc-171098'],
    ['500 g turkey mince', 'usda-fdc-2514747'],
    ['500 g chicken thighs', 'usda-fdc-2727567'],
    ['500 g chicken drumsticks', 'usda-fdc-172373'],
    ['500 g chicken wings', 'usda-fdc-2727568'],
    ['500 g chicken legs', 'usda-fdc-172378'],
    ['500 g duck', 'usda-fdc-172408'],
    ['500 g rabbit', 'ciqual-34001'],
    ['500 g goat', 'ciqual-21800'],
    ['500 g liver', 'usda-fdc-169451'],
    ['500 g ribs', 'usda-fdc-167853'],
    ['500 g beef stew meat', 'usda-fdc-170810'],
    ['500 g salmon', 'usda-fdc-2684441'],
    ['500 g trout', 'usda-fdc-173717'],
    ['500 g mussels', 'usda-fdc-174216'],
    ['200 g black beans', 'usda-fdc-173734'],
    ['200 g kidney beans', 'usda-fdc-173744'],
    ['200 g navy beans', 'usda-fdc-175202'],
    ['200 g peas', 'usda-fdc-170419'],
    ['200 g green peas', 'usda-fdc-170419'],
    ['200 g soybeans', 'usda-fdc-174270'],
    ['200 g noodles', 'usda-fdc-169755'],
  ])('anglisht "%s"', (text, id) => expect(ids(text, { language: 'en' })).toEqual([id]))

  it('"i zier" i thënë mbetet i zier', () => {
    expect(pot('400 g oriz i zier')[0].name).toBe('Oriz i bardhë, i zier')
    expect(pot('400 g cooked rice', { language: 'en' })[0].per100.kcal).toBeLessThan(200)
    expect(pot('500 g fasule të ziera')[0].per100.kcal).toBeLessThan(200)
  })

  it('ushqimi yt me po atë emër fiton; kopja e gatuar jo', () => {
    const own = (ref: string, name: string) => ({ ref, name, per100: MACROS, portion: null })
    expect(ids('400 g oriz', { known: [own('k1', 'Oriz i bardhë, i zier')] })).toEqual(['usda-fdc-2512381'])
    expect(ids('400 g oriz', { known: [own('k2', 'Oriz')] })).toEqual(['k2'])
  })

  it('ditari mbetet si ishte', () => {
    expect(pot('200 g oriz', { ingredients: false })[0].name).toBe('Oriz i bardhë, i zier')
  })
})
