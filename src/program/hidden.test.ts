import { describe, expect, it } from 'vitest'
import { adaptWorkout, NO_ADAPT } from './adapt'
import { alternatives } from './alternatives'
import { templateSubstitutes } from './hidden'
import { loadLibrary } from './library'
import { templateById } from './templates'

// "Mos e propozo" (V243): alternativat, "Përshtate për sot" dhe shabllonet e propozuara.

const bench = { name: 'Bench Press', libraryId: 'Barbell_Bench_Press_-_Medium_Grip', tracking: 'weight_reps' as const, primary: ['pectoralis_major_sternocostal'] }

describe('Mos e propozo', () => {
  it('ushtrimi i hequr del nga alternativat', async () => {
    const library = await loadLibrary()
    const [first] = alternatives({ library, current: bench, exclude: [], place: 'gym' })
    const after = alternatives({ library, current: bench, exclude: [], place: 'gym', hidden: new Set([first.id]) })
    expect(after.map((item) => item.id)).not.toContain(first.id)
    expect(after).toHaveLength(6)
  })

  it('"Përshtate për sot" nuk e zgjedh, edhe kur është zëvendësimi i parë i listës', async () => {
    const library = await loadLibrary()
    const input = {
      slots: [{ slotId: 's', position: 0, exerciseId: 'b', sets: 3, restSeconds: 90, target: { kind: 'reps' as const, min: 8, max: 10, beyond: false }, done: 0 }],
      exercises: { b: { ...bench, equipment: 'barbell' as const, secondary: [] } },
      library,
      options: { ...NO_ADAPT, place: 'home' as const },
    }
    expect(adaptWorkout(input).slots[0].swap?.id).toBe('Dumbbell_Bench_Press')
    expect(adaptWorkout({ ...input, hidden: new Set(['Dumbbell_Bench_Press']) }).slots[0].swap?.id).toBe('Incline_Dumbbell_Press')
  })

  it('shablloni i propozuar merr një alternativë për të njëjtin muskul, pa përsëritur një ushtrim', async () => {
    const library = await loadLibrary()
    const template = templateById('full_body_3')
    const id = template.program.slots[0].exerciseId
    const substitutes = templateSubstitutes(template, library, new Set([id]))
    const substitute = substitutes.get(id)!
    expect(substitute.primary[0]).toBe(library.find((entry) => entry.id === id)!.primary[0])
    expect(template.program.slots.map((slot) => slot.exerciseId)).not.toContain(substitute.id)
    expect(templateSubstitutes(template, library, new Set())).toEqual(new Map())
  })

  it('edhe te Shortcut to Size, sipas ID-së së bibliotekës', async () => {
    const substitutes = templateSubstitutes(templateById('shortcut_to_size'), await loadLibrary(), new Set([bench.libraryId]))
    expect(substitutes.get('Bench Press')?.primary[0]).toBe('chest')
  })

  it('në shtëpi zëvendësimi bëhet me pajisjet e shtëpisë', async () => {
    const library = await loadLibrary()
    const template = templateById('home_basics_3')
    for (const slot of template.program.slots) {
      const substitute = templateSubstitutes(template, library, new Set([slot.exerciseId])).get(slot.exerciseId)
      if (substitute) expect(['dumbbell', 'bodyweight', 'band', 'kettlebell']).toContain(substitute.equipment)
    }
  })
})
