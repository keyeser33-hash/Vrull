import { JOINTS } from './joint-load'
import { loadLibrary } from './library'
import { MUSCLE_GROUPS } from './muscles'
import { alternatives } from './alternatives'
import photos from './exercise-photos.json'
import { pickStretches, planSeconds, STRETCH_SECONDS, STRETCHES, stretchSteps, wholeBodyStretches } from './stretches'

// Shtrirja pas stërvitjes (V191): lista, zgjedhja sipas muskujve të seancës dhe hapat e numërimit.

const byId = new Map(STRETCHES.map((stretch) => [stretch.id as string, stretch]))
const groupsOf = (list: readonly { group: string }[]) => list.map((stretch) => stretch.group)
const push = [
  { groupId: 'gjoksi', sets: 12 },
  { groupId: 'tricepsi', sets: 9 },
  { groupId: 'pulpat', sets: 6 },
  { groupId: 'shpatullat', sets: 4.5 },
]

describe('lista e shtrirjeve', () => {
  it('çdo shtrirje ka grup të njohur, vend të vetin në radhë dhe të dyja fotot në app', () => {
    const groups = new Set(MUSCLE_GROUPS.map((group) => group.id))
    expect(STRETCHES.filter((stretch) => !groups.has(stretch.group)).map((stretch) => stretch.id)).toEqual([])
    expect(new Set(STRETCHES.map((stretch) => stretch.id)).size).toBe(STRETCHES.length)
    expect(new Set(STRETCHES.map((stretch) => stretch.order)).size).toBe(STRETCHES.length)
    expect(STRETCHES.filter((stretch) => !photos.ids.includes(stretch.id)).map((stretch) => stretch.id)).toEqual([])
  })

  it('emrat janë ata të burimit, me shenjat e tyre', () => {
    expect(['Childs_Pose', '90_90_Hamstring', 'Runners_Stretch', 'Triceps_Stretch'].map((id) => byId.get(id)?.name)).toEqual(["Child's Pose", '90/90 Hamstring', "Runner's Stretch", 'Triceps Stretch'])
  })

  it('shtrirjet nuk hyjnë te biblioteka dhe nuk ofrohen kurrë si zëvendësim i një ushtrimi', async () => {
    const library = await loadLibrary()
    expect(library.filter((item) => byId.has(item.id)).map((item) => item.id)).toEqual([])
    for (const group of MUSCLE_GROUPS) {
      const offered = alternatives({ library, current: { name: '', libraryId: null, tracking: 'weight_reps', primary: group.keys }, exclude: [], place: 'home', limit: 1000 })
      expect(offered.filter((item) => byId.has(item.id))).toEqual([])
    }
  })
})

describe('pickStretches', () => {
  it('një për grup, me radhën nga në këmbë te shtrirë', () => {
    const list = pickStretches(push)
    expect(groupsOf(list).sort()).toEqual(['gjoksi', 'pulpat', 'shpatullat', 'tricepsi'])
    expect(list.map((stretch) => stretch.order)).toEqual(list.map((stretch) => stretch.order).sort((a, b) => a - b))
  })

  it('mbi 6 grupe mbeten ato me më shumë sete', () => {
    const many = ['barku', 'mesi', 'gjoksi', 'shpina', 'bicepsi', 'tricepsi', 'pulpat', 'vithet'].map((groupId, index) => ({ groupId, sets: index + 1 }))
    const list = pickStretches(many)
    expect(list).toHaveLength(6)
    expect(groupsOf(list)).not.toContain('barku')
    expect(groupsOf(list)).not.toContain('mesi')
  })

  it('me pak grupe plotësohet deri te 4 nga fqinjët', () => {
    const list = pickStretches([{ groupId: 'vithet', sets: 8 }])
    expect(list).toHaveLength(4)
    expect(groupsOf(list)).toEqual(expect.arrayContaining(['vithet', 'kofshet-e-pasme', 'kuadricepsi', 'mesi']))
  })

  it('qafa dhe trapezi ndajnë një shtrirje, dhe një grup pa shtrirje (aduktorët) sjell fqinjët', () => {
    const neck = pickStretches([{ groupId: 'trapezi', sets: 6 }, { groupId: 'qafa', sets: 3 }])
    expect(neck.filter((stretch) => stretch.id === 'Side_Neck_Stretch')).toHaveLength(1)
    expect(neck.length).toBeGreaterThanOrEqual(4)
    expect(groupsOf(pickStretches([{ groupId: 'aduktoret', sets: 6 }]))).toEqual(expect.arrayContaining(['vithet', 'kofshet-e-pasme']))
  })

  it('pa grupe: gjithë trupi, gjashtë vendet e mëdha', () => {
    expect(groupsOf(wholeBodyStretches()).sort()).toEqual(['gjoksi', 'kofshet-e-pasme', 'kuadricepsi', 'pulpat', 'shpina', 'vithet'])
    expect(pickStretches([])).toEqual(wholeBodyStretches())
  })

  it('një vend që dhemb: asnjë shtrirje që e ngarkon, dhe lista mbetet së paku 4', () => {
    for (const joint of JOINTS) {
      for (const list of [pickStretches(push, { avoid: [joint] }), pickStretches([{ groupId: 'kuadricepsi', sets: 9 }, { groupId: 'vithet', sets: 6 }], { avoid: [joint] }), wholeBodyStretches({ avoid: [joint] })]) {
        expect(list.filter((stretch) => stretch.joints.includes(joint)).map((stretch) => stretch.id)).toEqual([])
        expect(list.length).toBeGreaterThanOrEqual(4)
      }
    }
  })

  it('kur dhemb çdo vend mbetet vetëm ajo që nuk ngarkon asnjë, pa u mbushur me të tjera', () => {
    expect(pickStretches(push, { avoid: JOINTS }).map((stretch) => stretch.id)).toEqual(['Side_Neck_Stretch'])
  })

  it('java tjetër jep shtrirjen tjetër të të njëjtit grup, dhe çdo shtrirje e listës del', () => {
    const seen = new Set<string>()
    for (let turn = 0; turn < 6; turn++) for (const { id } of MUSCLE_GROUPS) for (const stretch of pickStretches([{ groupId: id, sets: 4 }], { turn })) seen.add(stretch.id)
    expect(STRETCHES.filter((stretch) => !seen.has(stretch.id)).map((stretch) => stretch.id)).toEqual([])
    expect(pickStretches(push, { turn: 3 })).toEqual(pickStretches(push, { turn: 3 }))
  })
})

describe('hapat dhe koha', () => {
  it('dy anët njëra pas tjetrës; dy herë përsërit të njëjtën shtrirje para se të kalojë te tjetra', () => {
    const list = [byId.get('Shoulder_Stretch')!, byId.get('Childs_Pose')!]
    expect(stretchSteps(list, 1).map(({ stretch, side }) => [stretch.id, side])).toEqual([
      ['Shoulder_Stretch', 'left'],
      ['Shoulder_Stretch', 'right'],
      ['Childs_Pose', null],
    ])
    expect(stretchSteps(list, 2).map(({ stretch, side, round }) => [stretch.id, side, round])).toEqual([
      ['Shoulder_Stretch', 'left', 1],
      ['Shoulder_Stretch', 'right', 1],
      ['Shoulder_Stretch', 'left', 2],
      ['Shoulder_Stretch', 'right', 2],
      ['Childs_Pose', null, 1],
      ['Childs_Pose', null, 2],
    ])
  })

  it('koha: 30 sekonda mbajtje dhe 5 vendosje për çdo anë dhe herë', () => {
    const list = [byId.get('Shoulder_Stretch')!, byId.get('Childs_Pose')!]
    expect(STRETCH_SECONDS).toEqual({ settle: 5, hold: 30 })
    expect(planSeconds(list, 1)).toBe(105)
    expect(planSeconds(list, 2)).toBe(210)
    expect(planSeconds([], 2)).toBe(0)
  })
})
