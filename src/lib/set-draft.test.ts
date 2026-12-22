import { setDrafts } from './set-draft'

const from = { weightKg: 60, reps: 12, seconds: 0, rir: null }

describe('drafti i setit (V176a)', () => {
  it('kthehet vetëm kur propozimi është ai nga i cili u nis', () => {
    setDrafts.write('s1:bench:2', from, { ...from, weightKg: 65 })
    expect(setDrafts.read('s1:bench:2', from)).toEqual({ ...from, weightKg: 65 })
    // Seti i mëparshëm u ndreq me "Zhbëj" (40 kg): propozimi i ri fiton mbi 65-shin e vjetër.
    expect(setDrafts.read('s1:bench:2', { ...from, weightKg: 40 })).toBeUndefined()
    expect(setDrafts.read('s1:bench:3', from)).toBeUndefined()
  })

  it('vlerat e kthyera te propozimi e pastrojnë', () => {
    setDrafts.write('s1:row:1', from, { ...from, reps: 10 })
    setDrafts.write('s1:row:1', from, { ...from })
    expect(setDrafts.read('s1:row:1', from)).toBeUndefined()
    setDrafts.write('s1:row:1', from, { ...from, rir: 2 })
    setDrafts.clear('s1:row:1')
    expect(setDrafts.read('s1:row:1', from)).toBeUndefined()
  })
})
