import { describe, expect, it } from 'vitest'
import { LIBRARY_WITHOUT_GUIDE, guideFor } from './exercise-guide-data'
import { PROGRAM_TEMPLATES } from './templates'
import library from './library.json'

describe('guideFor', () => {
  it('gjen udhëzuesin sipas emrit ose ID-së së bibliotekës', () => {
    const byName = guideFor({ libraryId: null, name: 'Bench Press' })
    expect(byName?.exercise).toBe('Bench Press')
    expect(guideFor({ libraryId: 'Barbell_Bench_Press_-_Medium_Grip', name: 'Barbell Bench Press - Medium Grip' })).toBe(byName)
  })
  it('ushtrimi pa udhëzues kthen null (p.sh. 13 të Shortcut to Size)', () => {
    expect(guideFor({ libraryId: null, name: 'Hip Thrust' })).toBeNull()
    expect(guideFor({ libraryId: 'Arnold_Dumbbell_Press', name: 'Arnold Dumbbell Press' })).toBeNull()
  })
  it('çdo ushtrim i shablloneve të bibliotekës ka udhëzues, përveç atyre pa burim të pranuar (Vala 3b)', () => {
    const ids = new Set(PROGRAM_TEMPLATES.filter((template) => template.source.kind === 'library').flatMap((template) => template.program.slots.map((slot) => slot.exerciseId)))
    const names = new Map(library.exercises.map((exercise) => [exercise.id, exercise.name]))
    const missing = [...ids].filter((id) => !guideFor({ libraryId: id, name: names.get(id) ?? id })).sort()
    expect(missing).toEqual([...LIBRARY_WITHOUT_GUIDE].sort())
  })
})
