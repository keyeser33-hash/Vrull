import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { StoryViewer } from '@/components/ui/story-viewer'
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

describe('shenjat', () => {
  const button = (name: string, repeat?: string) => {
    const element = Object.assign(document.createElement('button'), { textContent: name })
    if (repeat) element.dataset.repeat = repeat
    return element
  }
  const second = (first: Element, next: Element) => {
    const memory = createTapMemory()
    memory.press()
    memory.accept(first, 0, 0, 1000)
    memory.press()
    return memory.accept(next, 0, 0, 1100)
  }

  it('`data-repeat` me të njëjtën vlerë kalon, edhe me emër ose element tjetër', () => {
    expect(second(button('0,5 L', 'water'), button('0,75 L', 'water'))).toBe(true)
  })

  it('vlerë tjetër, ose vetëm njëri me shenjë: e ndalur', () => {
    expect(second(button('Para', 'month-previous'), button('Pas', 'month-next'))).toBe(false)
    expect(second(button('+', 'add:1'), button('+', 'add:2'))).toBe(false)
    expect(second(button('+', 'add:1'), button('−'))).toBe(false)
    expect(second(button('Ruaj'), button('+', 'add:1'))).toBe(false)
  })

  it('mbulesa me `data-tap` mbahet mend; teksti i saj s\'është emër', () => {
    const cover = Object.assign(document.createElement('div'), { textContent: 'Faqja 1' })
    cover.dataset.tap = ''
    expect(second(cover, button('Shto 250 ml'))).toBe(false)
    const memory = createTapMemory()
    memory.press()
    memory.accept(cover, 0, 0, 1000)
    cover.textContent = 'Faqja 2'
    memory.press()
    expect(memory.accept(cover, 0, 0, 1100)).toBe(true)
  })
})

describe('mbulesat me `onClick`', () => {
  let remove = () => {}
  beforeEach(() => {
    remove = installDoubleTapGuard()
  })
  afterEach(() => remove())

  function Stories({ below, onClosed }: { below: () => void; onClosed: () => void }) {
    const [index, setIndex] = useState<number | null>(0)
    const pages = [0, 1, 2].map((n) => ({ key: String(n), label: `Faqja ${n + 1}`, children: <p>Teksti {n + 1}</p> }))
    return (
      <>
        <button type="button" onClick={below}>
          Poshtë
        </button>
        {index === null ? null : (
          <StoryViewer
            title="Story"
            pages={pages}
            index={index}
            onIndex={setIndex}
            onClose={() => {
              setIndex(null)
              onClosed()
            }}
          />
        )}
      </>
    )
  }

  it('story: prekjet me radhë kalojnë faqet, dhe e dyta pas mbylljes nuk vepron poshtë', async () => {
    const below = vi.fn()
    const closed = vi.fn()
    render(<Stories below={below} onClosed={closed} />)
    await tap(screen.getByText('Teksti 1'), 1000)
    await tap(screen.getByText('Teksti 2'), 1100)
    expect(screen.getByText('Teksti 3')).toBeInTheDocument()
    await tap(screen.getByText('Teksti 3'), 1200)
    expect(closed).toHaveBeenCalledOnce()
    await tap(screen.getByRole('button', { name: 'Poshtë' }), 1300)
    expect(below).not.toHaveBeenCalled()
  })

  it('story me pyetje të hapur: prekja pranë opsionit nuk mbahet mend, opsioni e merr prekjen e shpejtë', async () => {
    const answer = vi.fn()
    const pages = [
      {
        key: 'q',
        label: 'Pyetja',
        open: true,
        children: (
          <>
            <p>Si ndihesh?</p>
            <button type="button" onClick={answer}>
              Mirë
            </button>
          </>
        ),
      },
    ]
    render(<StoryViewer title="Story" pages={pages} index={0} onIndex={() => {}} onClose={() => {}} />)
    await tap(screen.getByText('Si ndihesh?'), 1000)
    await tap(screen.getByRole('button', { name: 'Mirë' }), 1250)
    expect(answer).toHaveBeenCalledOnce()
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
