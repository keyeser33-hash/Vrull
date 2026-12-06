import { act, render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { profilePhone } from '@/lib/profile-phone'
import { ProfileButton } from './screen-header'

// Butoni i profilit (V116): fotoja kur ka; pa foto, inicialet e emrit për miqtë; pa emër, shenja e Vrullit.
const PHOTO = `data:image/jpeg;base64,${'A'.repeat(100)}`

function renderButton() {
  const router = createMemoryRouter([{ path: '/', element: <ProfileButton /> }])
  render(<RouterProvider router={router} />)
  return screen.getByRole('link', { name: 'Profili dhe cilësimet' })
}

describe('butoni i profilit', () => {
  afterEach(() => {
    act(() => {
      profilePhone.setAvatar(null)
      profilePhone.setName(null)
    })
  })

  it('pa foto dhe pa emër: shenja e Vrullit; me emër: inicialet; me foto: fotoja', () => {
    const link = renderButton()
    expect(link.querySelector('img')).toBeNull()
    expect(link).toHaveTextContent('')
    act(() => profilePhone.setName('Andi Krasniqi'))
    expect(link).toHaveTextContent('AK')
    act(() => profilePhone.setAvatar(PHOTO))
    expect(link.querySelector('img')).toHaveAttribute('src', PHOTO)
    expect(link).not.toHaveTextContent('AK')
  })
})
