import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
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
