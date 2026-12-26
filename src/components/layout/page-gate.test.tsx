import { act, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { PageGate, useGatePart } from './page-gate'

// V200: skeleti mban lartësinë e fundit të faqes, që butoni mbrapa ta gjejë vendin ku ishte lëvizur ajo.
const gate = vi.hoisted(() => ({ settle: () => {} }))

function Part() {
  const [settled, setSettled] = useState(false)
  gate.settle = () => setSettled(true)
  useGatePart(settled)
  return <p>Pjesa</p>
}

const skeletonHeight = () => screen.getByText('Skeleti').parentElement!.style.minHeight

describe('PageGate', () => {
  it('skeleti nis pa lartësi, pastaj me atë që kishte faqja kur u la', async () => {
    const height = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(1400)
    onTestFinished(() => height.mockRestore())
    const router = createMemoryRouter([
      { path: '/faqja', element: <PageGate skeleton={<p>Skeleti</p>}><Part /></PageGate> },
      { path: '/tjetra', element: <p>Tjetra</p> },
    ], { initialEntries: ['/faqja'] })
    render(<RouterProvider router={router} />)
    expect(skeletonHeight()).toBe('')
    // Një faqe e lënë para se të mbushet nuk e mban lartësinë e skeletit.
    await act(() => router.navigate('/tjetra'))
    await act(() => router.navigate(-1))
    expect(skeletonHeight()).toBe('')
    act(() => gate.settle())
    expect(screen.queryByText('Skeleti')).not.toBeInTheDocument()
    await act(() => router.navigate('/tjetra'))
    await act(() => router.navigate(-1))
    expect(skeletonHeight()).toBe('1400px')
  })
})
