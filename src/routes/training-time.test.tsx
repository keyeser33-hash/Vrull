import { cleanup, render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { language } from '@/i18n/language'

// Ora e stërvitjes te Sot (V143): butoni është në vend që nga vizatimi i parë, edhe para se të ngarkohet leximi i vet.
vi.mock('@/data/app-data', () => ({ store: {}, useLocalQuery: () => undefined }))

async function renderButton(time?: string) {
  const { TrainingTimeButton } = await import('./training-time')
  const router = createMemoryRouter([{ path: '/', element: <TrainingTimeButton time={time} /> }])
  return render(<RouterProvider router={router} />)
}

describe('TrainingTimeButton', () => {
  afterEach(async () => {
    cleanup()
    await language.set('sq')
  })

  it('me orën e Sot-it del menjëherë me 44 px, shqip dhe anglisht', async () => {
    await renderButton('18:00')
    expect(screen.getByRole('button', { name: 'Ora e stërvitjes 18:00. Ndryshoje' })).toHaveTextContent('18:00 · Ndrysho')
    await language.set('en')
    expect(await screen.findByRole('button', { name: /18:00/ })).toHaveTextContent('18:00 · Change')
  })

  it('pa orë mban vendin me një kuti të padukshme, pa buton', async () => {
    const { container } = await renderButton()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(container.querySelector('[aria-hidden="true"].min-h-touch')).not.toBeNull()
  })
})
