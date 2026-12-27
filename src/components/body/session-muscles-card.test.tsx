import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { useEffect } from 'react'
import { MemoryRouter } from 'react-router'
import { SessionMusclesCard } from './session-muscles-card'

// WebGL ka, por modeli 3D nuk niset (V232a): figura 2D me muskujt e ndezur.
vi.mock('@/lib/webgl', () => ({ webglAvailable: () => true }))
vi.mock('@/data/app-data', () => ({ store: {}, useLocalQuery: () => [{ id: 'chest', keys: ['pectoralis_major_sternocostal'] }] }))
vi.mock('@/components/body/body-model', () => ({
  default: function Failing({ onError }: { onError?: () => void }) {
    useEffect(() => onError?.(), [onError])
    return <span>3d</span>
  },
}))

beforeEach(() => vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduce'), addEventListener() {}, removeEventListener() {} })))
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it('kur modeli 3D dështon, shfaqet figura 2D me muskujt', async () => {
  const { container } = render(
    <MemoryRouter>
      <SessionMusclesCard sessionId="s" />
    </MemoryRouter>,
  )
  await waitFor(() => expect(container.querySelector('svg .fill-ember')).not.toBeNull())
  expect(screen.queryByText('3d')).toBeNull()
})
