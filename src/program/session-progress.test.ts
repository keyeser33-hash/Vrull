import { groupNext, restAfterSet, sessionProgress } from './session-progress'
import type { PlannedSlot, SessionPlan } from './types'

const slot = (id: string, sets: number): PlannedSlot => ({
  slotId: id,
  position: 0,
  exerciseId: id,
  sets,
  restSeconds: 90,
  target: { kind: 'reps', min: 12, max: 15, beyond: false },
  technique: { type: 'none' },
})
const plan = { slots: [slot('a', 2), slot('b', 2), slot('c', 1)] } as SessionPlan
const logged = (...ids: string[]) => ids.map((slotId) => ({ slotId }))

describe('ecuria e seancës', () => {
  it('ushtrimi i parë që ka sete, dhe tjetri pas tij', () => {
    expect(sessionProgress(plan, logged('a'))).toMatchObject({ current: 0, next: 1, doneSets: 1, totalSets: 5 })
    expect(sessionProgress(plan, logged('a', 'a'))).toMatchObject({ current: 1, next: 2 })
    expect(sessionProgress(plan, logged('a', 'a')).slots.map((entry) => entry.done)).toEqual([2, 0, 0])
  })

  it('ushtrimi i zgjedhur nga lista, pastaj ai që mbetet më përpara', () => {
    expect(sessionProgress(plan, logged(), 'c')).toMatchObject({ current: 2, next: 0 })
    expect(sessionProgress(plan, logged('b', 'b'), 'a')).toMatchObject({ current: 0, next: 2 })
  })

  it('një ushtrim i zgjedhur por i mbaruar nuk mbetet në ekran', () => {
    expect(sessionProgress(plan, logged('c'), 'c')).toMatchObject({ current: 0, next: 1 })
  })

  it('kur mbarojnë të gjitha setet: asnjë ushtrim, gati për mbyllje', () => {
    expect(sessionProgress(plan, logged('a', 'a', 'b', 'b', 'c'))).toMatchObject({ current: null, next: null, doneSets: 5 })
    expect(sessionProgress(plan, logged('a', 'a', 'b', 'c'))).toMatchObject({ current: 1, next: null })
  })

  it('setet e tepërta nuk e kalojnë numrin e planit', () => {
    expect(sessionProgress(plan, logged('c', 'c')).doneSets).toBe(1)
  })
})

describe('stërvitja e lirë (V231)', () => {
  it('pushimi nis edhe pas setit të fundit: ushtrimet shtohen ende, ndaj seanca nuk ka mbaruar', () => {
    const free = { slots: [{ ...slot('free-a', 2), restSeconds: 60 }] } as SessionPlan
    expect(restAfterSet(free, logged('free-a', 'free-a'), free.slots[0])).toBe(60)
    expect(restAfterSet(plan, logged('a', 'a', 'b', 'b', 'c'), plan.slots[2])).toBe(0)
  })
})

describe('superset-et dhe qarqet (V110)', () => {
  const grouped = (id: string, position: number, sets: number, supersetGroup?: number, restSeconds = 90): PlannedSlot => ({
    ...slot(id, sets),
    position,
    restSeconds,
    ...(supersetGroup ? { supersetGroup } : {}),
  })
  // a vetëm; b dhe c superset (c ka një set më pak); d vetëm.
  const superset = { slots: [grouped('a', 0, 1), grouped('b', 1, 3, 1, 75), grouped('c', 2, 2, 1, 60), grouped('d', 3, 1)] } as SessionPlan

  it('një set i çdo ushtrimi me radhë: b, c, b, c, pastaj b vetëm', () => {
    const order: string[] = []
    const sets: { slotId: string }[] = []
    for (;;) {
      const progress = sessionProgress(superset, sets)
      if (progress.current === null) break
      const id = progress.slots[progress.current].slot.slotId
      order.push(id)
      sets.push({ slotId: id })
    }
    expect(order).toEqual(['a', 'b', 'c', 'b', 'c', 'b', 'd'])
  })

  it('ushtrimi i zgjedhur mbetet në ekran edhe brenda grupit', () => {
    expect(sessionProgress(superset, logged('a'), 'c').current).toBe(2)
  })

  it('pa pushim mes ushtrimeve të raundit; pushimi i slotit pas setit të fundit të raundit', () => {
    expect(restAfterSet(superset, logged('a'), superset.slots[0])).toBe(90)
    expect(restAfterSet(superset, logged('a', 'b'), superset.slots[1])).toBe(0)
    expect(restAfterSet(superset, logged('a', 'b', 'c'), superset.slots[2])).toBe(75)
    expect(restAfterSet(superset, logged('a', 'b', 'c', 'b', 'c', 'b'), superset.slots[1])).toBe(75)
  })

  it('pushimi pas raundit është më i gjati i grupit, cilido ushtrim ta mbyllë', () => {
    expect(restAfterSet(superset, logged('a', 'b', 'c'), superset.slots[2])).toBe(75)
  })

  it('grupi i nisur me dorë vazhdon: ushtrimi tjetër i raundit, pastaj raundi tjetër, edhe me një ushtrim para tij të hapur', () => {
    expect(groupNext(superset, logged('b'), superset.slots[1])).toBe('c')
    expect(groupNext(superset, logged('b', 'c'), superset.slots[2])).toBe('b')
    expect(groupNext(superset, logged('b', 'c', 'b', 'c', 'b'), superset.slots[1])).toBeNull()
    expect(groupNext(superset, logged('a'), superset.slots[0])).toBeNull()
  })

  it('pas setit të fundit të seancës s’ka pushim', () => {
    expect(restAfterSet(superset, logged('a', 'b', 'c', 'b', 'c', 'b', 'd'), superset.slots[3])).toBe(0)
  })

  it('pa grupe, pushimi i slotit si më parë', () => {
    expect(restAfterSet(plan, logged('a'), plan.slots[0])).toBe(90)
    expect(restAfterSet(plan, logged('a', 'a', 'b', 'b', 'c'), plan.slots[2])).toBe(0)
  })
})
