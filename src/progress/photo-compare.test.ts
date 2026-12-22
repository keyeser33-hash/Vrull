import type { PhotoDay, PhotoRef, Pose } from '@/data/photos'
import { centerCrop, comparablePoses, comparePair, firstMissingPose, ghostPhoto, nextPose, photoWeekWeight, poseDates } from './photo-compare'

// Fotot krah për krah (V123): pozat me të paktën dy data, parazgjedhjet (e para dhe e fundit), zgjedhjet që
// mbajnë radhën Para < Pas, dhe pesha e javës së fotos.

const ref = (date: string, pose: Pose): PhotoRef => ({ id: `${date}-${pose}`, date, pose, storagePath: `u/${date}-${pose}.jpg`, local: true, uploaded: true })
const day = (date: string, ...poses: Pose[]): PhotoDay => ({ date, photos: Object.fromEntries(poses.map((pose) => [pose, ref(date, pose)])) })

// Si `photoTimeline`: më e reja e para.
const TIMELINE: PhotoDay[] = [day('2026-12-01', 'front', 'side'), day('2026-11-15', 'front'), day('2026-11-01', 'front', 'back'), day('2026-10-01', 'side')]

describe('pozat që krahasohen', () => {
  it('vetëm pozat me ≥ 2 data, me radhën e ekranit (para, anash, mbrapa)', () => {
    expect(comparablePoses(TIMELINE)).toEqual(['front', 'side'])
    expect(comparablePoses([day('2026-12-01', 'front', 'side', 'back')])).toEqual([])
    expect(comparablePoses([])).toEqual([])
  })

  it('datat e një poze nga e vjetra te e reja', () => {
    expect(poseDates(TIMELINE, 'front')).toEqual(['2026-11-01', '2026-11-15', '2026-12-01'])
    expect(poseDates(TIMELINE, 'back')).toEqual(['2026-11-01'])
  })
})

describe('çifti i krahasimit', () => {
  it('parazgjedhja: poza e parë që krahasohet, data e parë dhe e fundit', () => {
    const pair = comparePair(TIMELINE, {})!
    expect(pair.pose).toBe('front')
    expect([pair.before.date, pair.after.date]).toEqual(['2026-11-01', '2026-12-01'])
    expect(pair.before.photo).toEqual(ref('2026-11-01', 'front'))
    expect(pair.after.photo).toEqual(ref('2026-12-01', 'front'))
    expect(pair.poses).toEqual(['front', 'side'])
  })

  it('poza e zgjedhur; një pozë pa dy data kthehet te e para', () => {
    expect(comparePair(TIMELINE, { pose: 'side' })).toMatchObject({ pose: 'side', before: { date: '2026-10-01' }, after: { date: '2026-12-01' } })
    expect(comparePair(TIMELINE, { pose: 'back' })!.pose).toBe('front')
  })

  it('datat e zgjedhura; Para ka vetëm datat para Pas-it dhe Pas vetëm ato pas Para-s', () => {
    const pair = comparePair(TIMELINE, { pose: 'front', before: '2026-11-15' })!
    expect([pair.before.date, pair.after.date]).toEqual(['2026-11-15', '2026-12-01'])
    expect(pair.beforeOptions).toEqual(['2026-11-01', '2026-11-15'])
    expect(pair.afterOptions).toEqual(['2026-12-01'])
    const later = comparePair(TIMELINE, { pose: 'front', after: '2026-11-15' })!
    expect(later.beforeOptions).toEqual(['2026-11-01'])
    expect(later.afterOptions).toEqual(['2026-11-15', '2026-12-01'])
  })

  it('një zgjedhje që nuk vlen (data pa foto, radha e kundërt) kthehet te parazgjedhja', () => {
    expect(comparePair(TIMELINE, { pose: 'front', before: '2026-10-01' })).toMatchObject({ before: { date: '2026-11-01' } })
    expect(comparePair(TIMELINE, { pose: 'front', before: '2026-12-01', after: '2026-11-01' })).toMatchObject({ before: { date: '2026-11-01' }, after: { date: '2026-12-01' } })
  })

  it('pa asnjë pozë me dy data: null', () => {
    expect(comparePair([day('2026-12-01', 'front')], {})).toBeNull()
  })
})

describe('hija e fotos së kaluar (V192)', () => {
  it('fotoja më e re e asaj poze, nga një ditë para sotit', () => {
    expect(ghostPhoto(TIMELINE, 'front', '2026-12-22')).toEqual(ref('2026-12-01', 'front'))
    expect(ghostPhoto(TIMELINE, 'back', '2026-12-22')).toEqual(ref('2026-11-01', 'back'))
  })

  it('fotoja e sotme nuk është hije: një foto e re e zëvendëson atë, ndaj vlen ajo para saj', () => {
    expect(ghostPhoto(TIMELINE, 'front', '2026-12-01')).toEqual(ref('2026-11-15', 'front'))
    expect(ghostPhoto(TIMELINE, 'side', '2026-12-01')).toEqual(ref('2026-10-01', 'side'))
  })

  it('pa foto më të hershme: pa hije; radha e listës nuk ka rëndësi', () => {
    expect(ghostPhoto([day('2026-12-01', 'front')], 'front', '2026-12-01')).toBeNull()
    expect(ghostPhoto(TIMELINE, 'back', '2026-11-01')).toBeNull()
    expect(ghostPhoto([], 'front', '2026-12-22')).toBeNull()
    expect(ghostPhoto([...TIMELINE].reverse(), 'front', '2026-12-22')).toEqual(ref('2026-12-01', 'front'))
  })
})

describe('poza tjetër pa foto sot (V192)', () => {
  const today = '2026-12-22'

  it('ndjek radhën para, anash, mbrapa, dhe kthehet te fillimi', () => {
    expect(nextPose([], today, 'front')).toBe('side')
    expect(nextPose([], today, 'side')).toBe('back')
    expect(nextPose([], today, 'back')).toBe('front')
  })

  it('kapërcen pozat e bëra sot; fotot e ditëve të tjera nuk numërohen', () => {
    expect(nextPose([day(today, 'front', 'side'), ...TIMELINE], today, 'front')).toBe('back')
    expect(nextPose([day(today, 'front', 'back'), ...TIMELINE], today, 'back')).toBe('side')
  })

  it('poza e sapobërë nuk kthehet, edhe kur lista ende nuk e ka; kur s\'ka më, null', () => {
    expect(nextPose([day(today, 'side', 'back')], today, 'front')).toBeNull()
    expect(nextPose([day(today, 'front', 'side', 'back')], today, 'side')).toBeNull()
  })
})

it('fotot e sotme nisin te poza e parë që mungon; të gjitha të bëra, null (V192)', () => {
  expect(firstMissingPose(TIMELINE, '2026-12-22')).toBe('front')
  expect(firstMissingPose([day('2026-12-22', 'front'), ...TIMELINE], '2026-12-22')).toBe('side')
  expect(firstMissingPose([day('2026-12-22', 'front', 'side', 'back')], '2026-12-22')).toBeNull()
})

describe('prerja qendrore 3:4 (V192)', () => {
  it('pamja më e gjerë pritet anash, njësoj si object-cover', () => {
    expect(centerCrop(1920, 1440, 3 / 4)).toEqual({ x: 420, y: 0, width: 1080, height: 1440 })
    expect(centerCrop(1280, 720, 3 / 4)).toEqual({ x: 370, y: 0, width: 540, height: 720 })
  })

  it('pamja më e lartë pritet sipër dhe poshtë', () => {
    expect(centerCrop(720, 1280, 3 / 4)).toEqual({ x: 0, y: 160, width: 720, height: 960 })
  })

  it('pamja 3:4 mbetet e tërë', () => {
    expect(centerCrop(1440, 1920, 3 / 4)).toEqual({ x: 0, y: 0, width: 1440, height: 1920 })
  })

  it('me përmasa të çuditshme del numër i plotë brenda pamjes', () => {
    for (const [width, height] of [[1, 1], [101, 77], [77, 101], [641, 479], [479, 641]] as const) {
      const crop = centerCrop(width, height, 3 / 4)
      for (const value of Object.values(crop)) expect(Number.isInteger(value)).toBe(true)
      expect(crop.width).toBeGreaterThan(0)
      expect(crop.height).toBeGreaterThan(0)
      expect(crop.x + crop.width).toBeLessThanOrEqual(width)
      expect(crop.y + crop.height).toBeLessThanOrEqual(height)
    }
  })
})

describe('pesha e javës së fotos', () => {
  // Java e hënë 23 – e diel 29 nëntor 2026.
  const weights = [
    { date: '2026-11-22', kg: 90 },
    { date: '2026-11-23', kg: 80 },
    { date: '2026-11-26', kg: 81 },
    { date: '2026-11-29', kg: 82.5 },
    { date: '2026-11-30', kg: 70 },
  ]

  it('mesatarja e peshimeve të javës kalendarike (e hënë–e diel), si pesha e javës te Progresi', () => {
    expect(photoWeekWeight(weights, '2026-11-25')).toBe(81.17)
    expect(photoWeekWeight(weights, '2026-11-23')).toBe(81.17)
    expect(photoWeekWeight(weights, '2026-11-29')).toBe(81.17)
  })

  it('java pa peshim: pa peshë', () => {
    expect(photoWeekWeight(weights, '2026-11-10')).toBeNull()
    expect(photoWeekWeight([], '2026-11-25')).toBeNull()
  })
})
