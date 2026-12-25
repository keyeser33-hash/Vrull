import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { tap } from '@/test/tap'
import { acceptTap, createTapMemory, installDoubleTapGuard, isStrayTap, type Tap } from './double-tap'

const save = {}
const first: Tap = { element: save, name: 'Ruaj', x: 100, y: 700, at: 1000 }

describe('a është e dyta e një prekjeje të dyfishtë', () => {
  it('mbi tjetër element, ose mbi të njëjtin me emër tjetër, brenda 350 ms dhe 24 px', () => {
    expect(isStrayTap(first, { ...first, element: {}, at: 1150 })).toBe(true)
    expect(isStrayTap(first, { ...first, name: 'Mbyll', at: 1350, x: 124 })).toBe(true)
  })

  it('e njëjta gjë me të njëjtin emër, më vonë, ose larg: prekje e re', () => {
    expect(isStrayTap(first, { ...first, at: 1100 })).toBe(false)
    expect(isStrayTap(first, { ...first, element: {}, at: 1351 })).toBe(false)
    expect(isStrayTap(first, { ...first, element: {}, at: 1100, x: 125 })).toBe(false)
    expect(isStrayTap(null, first)).toBe(false)
  })
})

describe('kujtesa e rojës', () => {
  const button = (name: string) => Object.assign(document.createElement('button'), { textContent: name })

  it('një klikim i ndalur nuk e zgjat dritaren', () => {
    const memory = createTapMemory()
    const [a, b] = [button('A'), button('B')]
    memory.press()
    expect(memory.accept(a, 0, 0, 1000)).toBe(true)
    memory.press()
    expect(memory.accept(b, 0, 0, 1300)).toBe(false)
    memory.press()
    expect(memory.accept(b, 0, 0, 1400)).toBe(true)
  })

  it('pa `pointerdown` të ri nuk është prekje e dytë (klikimi i një label-i te fusha e vet)', () => {
    const memory = createTapMemory()
    memory.press()
    expect(memory.accept(button('Etiketa'), 0, 0, 1000)).toBe(true)
    expect(memory.accept(document.createElement('input'), 0, 0, 1000)).toBe(true)
  })

  it('sfondi bllokohet, por nuk mbahet mend: as `<html>`-i para përsëritjes së kalimit', () => {
    const memory = createTapMemory()
    const backdrop = document.createElement('div')
    memory.press()
    expect(memory.accept(button('Hap'), 0, 0, 1000)).toBe(true)
    memory.press()
    expect(memory.accept(backdrop, 0, 0, 1100)).toBe(false)
    expect(memory.accept(button('Tjetër'), 0, 0, 1120)).toBe(false)
    memory.press()
    expect(memory.accept(backdrop, 300, 0, 2000)).toBe(true)
    expect(memory.accept(button('Larg'), 300, 0, 2010)).toBe(true)
  })
})

describe('roja te faqja', () => {
  let remove = () => {}
  beforeEach(() => {
    remove = installDoubleTapGuard()
  })
  afterEach(() => remove())

  function Screen({ onSkip, onPlus }: { onSkip: () => void; onPlus: () => void }) {
    const [saved, setSaved] = useState(false)
    const [on, setOn] = useState(false)
    return (
      <>
        <button type="button" onClick={onPlus}>
          +250
        </button>
        {saved ? (
          <button type="button" onClick={onSkip}>
            Kapërce
          </button>
        ) : (
          <button type="button" onClick={() => setSaved(true)}>
            Ruaj
          </button>
        )}
        <label>
          <input type="checkbox" checked={on} onChange={() => setOn(!on)} />
          Kreatina
        </label>
      </>
    )
  }

  it('React nuk e merr klikimin e ndalur; prekja tjetër, më vonë, kalon', async () => {
    const skip = vi.fn()
    render(<Screen onSkip={skip} onPlus={() => {}} />)
    await tap(screen.getByRole('button', { name: 'Ruaj' }), 1000)
    await tap(screen.getByRole('button', { name: 'Kapërce' }), 1120)
    expect(skip).not.toHaveBeenCalled()
    await tap(screen.getByRole('button', { name: 'Kapërce' }), 1600)
    expect(skip).toHaveBeenCalledOnce()
  })

  it('e njëjta gjë dy herë shpejt, tastiera dhe klikimet me kod kalojnë', async () => {
    const plus = vi.fn()
    const skip = vi.fn()
    render(<Screen onSkip={skip} onPlus={plus} />)
    await tap(screen.getByRole('button', { name: '+250' }), 1000)
    await tap(screen.getByRole('button', { name: '+250' }), 1080)
    expect(plus).toHaveBeenCalledTimes(2)
    await tap(screen.getByRole('button', { name: 'Ruaj' }), 1100)
    expect(screen.getByRole('button', { name: 'Ruaj' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Ruaj' }))
    expect(screen.getByRole('button', { name: 'Kapërce' })).toBeInTheDocument()
  })

  it('prekja mbi etiketën e ndërron kutinë, edhe dy herë', async () => {
    render(<Screen onSkip={() => {}} onPlus={() => {}} />)
    await tap(screen.getByText('Kreatina'), 1000)
    expect(screen.getByRole('checkbox')).toBeChecked()
    await tap(screen.getByText('Kreatina'), 1100)
    expect(screen.getByRole('checkbox')).not.toBeChecked()
  })

  it('klikimi që app-i e përsërit vetë (kalimi i faqes) pyet të njëjtën rojë', async () => {
    render(<Screen onSkip={() => {}} onPlus={() => {}} />)
    const plus = screen.getByRole('button', { name: '+250' })
    await tap(plus, 1000)
    fireEvent.pointerDown(document.body)
    expect(acceptTap(screen.getByRole('button', { name: 'Ruaj' }), 180, 730, 1100)).toBe(false)
  })

  it('pa rojë, gjithçka kalon', () => {
    remove()
    expect(acceptTap(document.body, 0, 0, 0)).toBe(true)
  })
})
