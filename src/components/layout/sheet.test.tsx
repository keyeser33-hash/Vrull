import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { Sheet } from './sheet'

function draw(onClose: () => void) {
  return (
    <Sheet title="Makrot e shpejta" onClose={onClose}>
      <input aria-label="Emri" />
    </Sheet>
  )
}

describe('fleta', () => {
  it('merr fokusin kur hapet, por jo sa herë vizatohet prindi: shkrimi te një fushë nuk ndërpritet', async () => {
    const user = userEvent.setup()
    const { rerender } = render(draw(() => undefined))
    expect(screen.getByRole('dialog', { name: 'Makrot e shpejta' })).toHaveFocus()
    await user.type(screen.getByLabelText('Emri'), 'Dre')
    rerender(draw(() => undefined))
    await user.keyboard('ka')
    expect(screen.getByLabelText('Emri')).toHaveValue('Dreka')
  })

  it('Escape thërret mbylljen e fundit, jo atë të vizatimit të parë', async () => {
    const user = userEvent.setup()
    const first = vi.fn()
    const last = vi.fn()
    const { rerender } = render(draw(first))
    rerender(draw(last))
    await user.keyboard('{Escape}')
    expect(first).not.toHaveBeenCalled()
    expect(last).toHaveBeenCalledOnce()
  })
})

// V225c (g8): fleta e mban fokusin brenda dhe ia kthen vendit nga u hap.
function Page({ opener = 'button', children }: { opener?: 'button' | 'field'; children?: (close: () => void) => React.ReactNode }) {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)
  return (
    <>
      {opener === 'button' ? <button onClick={() => setOpen(true)}>Hap</button> : <input aria-label="Kërko" onKeyDown={(event) => event.key === 'Enter' && setOpen(true)} />}
      <a href="#pas">Pas fletës</a>
      {open ? (
        children ? (
          children(close)
        ) : (
          <Sheet title="Pesha sot" onClose={close} footer={<button>Ruaj</button>}>
            <input aria-label="Pesha" />
            <label>
              <input type="radio" name="njesia" /> kg
            </label>
            <label>
              <input type="radio" name="njesia" defaultChecked /> lb
            </label>
            <label>
              <input type="radio" name="njesia" /> st
            </label>
          </Sheet>
        )
      ) : null}
    </>
  )
}

describe('fokusi i fletës', () => {
  const dialog = () => screen.getByRole('dialog')

  it('Tab-i rri brenda, para dhe mbrapa, edhe kur fokusi ka rënë te faqja', async () => {
    const user = userEvent.setup()
    render(<Page />)
    await user.click(screen.getByRole('button', { name: 'Hap' }))
    for (let step = 0; step < 8; step++) {
      await user.tab()
      expect(dialog()).toContainElement(document.activeElement as HTMLElement)
    }
    for (let step = 0; step < 8; step++) {
      await user.tab({ shift: true })
      expect(dialog()).toContainElement(document.activeElement as HTMLElement)
    }
    ;(document.activeElement as HTMLElement).blur()
    await user.tab()
    expect(dialog()).toContainElement(document.activeElement as HTMLElement)
  })

  it('grupi i radiove në fund numërohet si një ndalesë', async () => {
    const user = userEvent.setup()
    render(
      <Page>
        {(close) => (
          <Sheet title="Njësia" onClose={close}>
            <label>
              <input type="radio" name="n" defaultChecked /> kg
            </label>
            <label>
              <input type="radio" name="n" /> lb
            </label>
          </Sheet>
        )}
      </Page>,
    )
    await user.click(screen.getByRole('button', { name: 'Hap' }))
    await user.tab()
    await user.tab()
    expect(screen.getByRole('radio', { name: 'kg' })).toHaveFocus()
    await user.tab()
    expect(screen.getByRole('button', { name: 'Mbyll' })).toHaveFocus()
  })

  it('pas mbylljes fokusi kthehet te butoni nga u hap, pa e lëvizur faqen', async () => {
    const user = userEvent.setup()
    render(<Page />)
    const opener = screen.getByRole('button', { name: 'Hap' })
    const focus = vi.spyOn(opener, 'focus')
    await user.click(opener)
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(opener).toHaveFocus()
    expect(focus).toHaveBeenLastCalledWith({ preventScroll: true })
  })

  it('kur hapja ishte nga një fushë teksti, fokusi nuk kthehet: tastiera nuk hapet', async () => {
    const user = userEvent.setup()
    render(<Page opener="field" />)
    await user.type(screen.getByLabelText('Kërko'), 'a{Enter}')
    await user.keyboard('{Escape}')
    expect(screen.getByLabelText('Kërko')).not.toHaveFocus()
  })

  it('fusha që e merr fokusin vetë e mban; mbyllja kthen te butoni', async () => {
    const user = userEvent.setup()
    render(
      <Page>
        {(close) => (
          <Sheet title="Sasia" onClose={close}>
            <input aria-label="Ml" autoFocus />
          </Sheet>
        )}
      </Page>,
    )
    const opener = screen.getByRole('button', { name: 'Hap' })
    await user.click(opener)
    expect(screen.getByLabelText('Ml')).toHaveFocus()
    await user.click(screen.getByRole('button', { name: 'Mbyll' }))
    expect(opener).toHaveFocus()
  })

  it('fleta mbi fletë: Tab-i rri te e sipërmja dhe mbyllja kthen te fleta poshtë, pastaj te faqja', async () => {
    const user = userEvent.setup()
    function Two({ close }: { close: () => void }) {
      const [inner, setInner] = useState(false)
      return (
        <>
          <Sheet title="Poshtë" onClose={close}>
            <button onClick={() => setInner(true)}>Sipër</button>
          </Sheet>
          {inner ? (
            <Sheet title="Lart" onClose={() => setInner(false)}>
              <button>Brenda</button>
            </Sheet>
          ) : null}
        </>
      )
    }
    render(<Page>{(close) => <Two close={close} />}</Page>)
    const opener = screen.getByRole('button', { name: 'Hap' })
    await user.click(opener)
    await user.click(screen.getByRole('button', { name: 'Sipër' }))
    const top = screen.getByRole('dialog', { name: 'Lart' })
    for (let step = 0; step < 4; step++) {
      await user.tab()
      expect(top).toContainElement(document.activeElement as HTMLElement)
    }
    await user.click(within(top).getByRole('button', { name: 'Mbyll' }))
    expect(screen.getByRole('button', { name: 'Sipër' })).toHaveFocus()
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Mbyll' }))
    expect(opener).toHaveFocus()
  })

  it('Escape mbyll vetëm fletën e sipërme', async () => {
    const user = userEvent.setup()
    const below = vi.fn()
    const above = vi.fn()
    render(
      <>
        <Sheet title="Poshtë" onClose={below}>
          <span />
        </Sheet>
        <Sheet title="Lart" onClose={above}>
          <span />
        </Sheet>
      </>,
    )
    await user.keyboard('{Escape}')
    expect(above).toHaveBeenCalledOnce()
    expect(below).not.toHaveBeenCalled()
  })

  it('Tab-i arrin videon kur ajo është elementi i fundit', () => {
    render(
      <Sheet title="Video" onClose={() => undefined}>
        <video controls data-testid="video" />
      </Sheet>,
    )
    // jsdom nuk e fokuson `<video controls>` (Chrome po): kontrollohet që cikli e sheh si skaj.
    const close = screen.getByRole('button', { name: 'Mbyll' })
    close.focus()
    // Përpara nga "Mbyll" shfletuesi vazhdon vetë te videoja: Tab-i nuk ndalet.
    expect(fireEvent.keyDown(close, { key: 'Tab' })).toBe(true)
    // Mbrapsht nga i pari cikli kalon te videoja.
    const focus = vi.spyOn(screen.getByTestId('video'), 'focus')
    expect(fireEvent.keyDown(close, { key: 'Tab', shiftKey: true })).toBe(false)
    expect(focus).toHaveBeenCalledOnce()
  })

  it('fleta që zëvendëson një tjetër: mbyllja kthen te butoni i parë', async () => {
    const user = userEvent.setup()
    function Swap({ close }: { close: () => void }) {
      const [second, setSecond] = useState(false)
      return second ? (
        <Sheet key="b" title="E dyta" onClose={close}>
          <span />
        </Sheet>
      ) : (
        <Sheet key="a" title="E para" onClose={close}>
          <button onClick={() => setSecond(true)}>Tutje</button>
        </Sheet>
      )
    }
    render(<Page>{(close) => <Swap close={close} />}</Page>)
    const opener = screen.getByRole('button', { name: 'Hap' })
    await user.click(opener)
    await user.click(screen.getByRole('button', { name: 'Tutje' }))
    expect(screen.getByRole('dialog', { name: 'E dyta' })).toContainElement(document.activeElement as HTMLElement)
    await user.click(screen.getByRole('button', { name: 'Mbyll' }))
    expect(opener).toHaveFocus()
  })
})
