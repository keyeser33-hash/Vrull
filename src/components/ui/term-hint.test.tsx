import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { language } from '@/i18n/language'
import { RirPicker } from './rir-picker'
import { TermHint } from './term-hint'

afterEach(() => act(() => language.set('sq')))

describe('shkurtesat me shpjegim (V98)', () => {
  it('RIR: butoni hap një fletë me kuptimin shqip, pastaj mbyllet', async () => {
    const user = userEvent.setup()
    render(<TermHint term="rir" />)
    await user.click(screen.getByRole('button', { name: 'Çfarë është RIR?' }))
    expect(screen.getByRole('dialog')).toHaveTextContent('Sa përsëritje të kishin mbetur në rezervë')
    await user.click(screen.getByRole('button', { name: 'Mbyll' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('e1RM: shpjegimi në shqip dhe në anglisht', async () => {
    const user = userEvent.setup()
    render(<TermHint term="e1rm" />)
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
    render(<RirPicker value={2} onChange={() => {}} />)
    await user.click(screen.getByRole('button', { name: 'What is RIR?' }))
    expect(screen.getByRole('dialog')).toHaveTextContent('Reps in reserve')
  })
})
