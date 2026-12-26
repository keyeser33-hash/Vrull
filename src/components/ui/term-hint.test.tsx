import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { language } from '@/i18n/language'
import { RirPicker } from './rir-picker'
import { TermHint } from './term-hint'

afterEach(() => act(() => language.set('sq')))

function renderIn(element: ReactNode) {
  const router = createMemoryRouter([{ path: '/a', element }], { initialEntries: [{ pathname: '/a', search: '?seti=1', state: { child: 1 } }] })
  render(<RouterProvider router={router} />)
  return router
}

describe('shkurtesat me shpjegim (V98)', () => {
  it('RIR: butoni hap një fletë me kuptimin shqip, pastaj mbyllet', async () => {
    const user = userEvent.setup()
    renderIn(<TermHint term="rir" />)
    await user.click(screen.getByRole('button', { name: 'Çfarë është RIR?' }))
    expect(screen.getByRole('dialog')).toHaveTextContent('Sa përsëritje të kishin mbetur në rezervë')
    await user.click(screen.getByRole('button', { name: 'Mbyll' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('e1RM: shpjegimi në shqip dhe në anglisht', async () => {
    const user = userEvent.setup()
    renderIn(<TermHint term="e1rm" />)
    await user.click(screen.getByRole('button', { name: 'Çfarë është e1RM?' }))
    expect(screen.getByRole('dialog')).toHaveTextContent('Pesha e vlerësuar për një përsëritje maksimale')
    await user.click(screen.getByRole('button', { name: 'Mbyll' }))
    act(() => language.set('en'))
    await user.click(screen.getByRole('button', { name: 'What is e1RM?' }))
    expect(screen.getByRole('dialog')).toHaveTextContent('Estimated one-rep max')
  })

  it('zgjedhja e RIR-it e ka butonin e shpjegimit, anglisht "Reps in reserve"', async () => {
    const user = userEvent.setup()
    act(() => language.set('en'))
    renderIn(<RirPicker value={2} onChange={() => {}} />)
    await user.click(screen.getByRole('button', { name: 'What is RIR?' }))
    expect(screen.getByRole('dialog')).toHaveTextContent('Reps in reserve')
  })

  it('"mbrapa" mbyll vetëm shpjegimin: adresa dhe gjendja mbeten, dhe hapet vetëm ai që u prek', async () => {
    const user = userEvent.setup()
    const router = renderIn(
      <>
        <TermHint term="rir" />
        <TermHint term="rir" />
      </>,
    )
    await user.click(screen.getAllByRole('button', { name: 'Çfarë është RIR?' })[1])
    expect(screen.getAllByRole('dialog')).toHaveLength(1)
    expect(router.state.location.search).toBe('?seti=1&shpjegim=rir')
    expect(router.state.location.state).toMatchObject({ child: 1 })
    await act(() => router.navigate(-1))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(router.state.location.pathname + router.state.location.search).toBe('/a?seti=1')
  })
})
