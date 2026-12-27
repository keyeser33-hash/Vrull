import { givenName, NAME_MAX, noteRest, withName } from './workout-name'
import { freeThemes } from './free-name'

describe('emri i një stërvitjeje të lirë (V263a)', () => {
  it('është rreshti i parë i shënimit', () => {
    expect(givenName('Push A\nLodhur sot')).toBe('Push A')
    expect(givenName('  Push A  ')).toBe('Push A')
    expect(noteRest('Push A\nLodhur sot\nshumë')).toBe('Lodhur sot\nshumë')
  })

  it('mungon pa shënim dhe kur rreshti i parë është bosh', () => {
    for (const notes of [null, undefined, '', '\nvetëm shënim', 12]) expect(givenName(notes)).toBeNull()
    expect(noteRest('\nvetëm shënim')).toBe('vetëm shënim')
    expect(noteRest('Push A')).toBeNull()
    expect(noteRest(null)).toBeNull()
  })

  it('nuk lexohet si shenja e emrit nga muskujt', () => {
    const name = givenName('free:arms')!
    expect(freeThemes(name)).toBeNull()
    expect(name.trim()).toBe('free:arms')
  })

  it('pritet kur është shumë i gjatë', () => {
    expect(givenName('a'.repeat(300))).toHaveLength(NAME_MAX)
  })

  it('shkruhet mbi shënimin pa e prekur pjesën tjetër', () => {
    expect(withName(null, 'Push A')).toBe('Push A')
    expect(withName('Vjetër\nLodhur', ' Re ')).toBe('Re\nLodhur')
    expect(withName('\nLodhur', 'Re')).toBe('Re\nLodhur')
    expect(withName('Vjetër\nLodhur', '')).toBe('\nLodhur')
    expect(withName('Vjetër', '  ')).toBeNull()
    expect(withName(null, 'një\ndy')).toBe('një dy')
  })
})
