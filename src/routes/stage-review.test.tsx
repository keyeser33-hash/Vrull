import { cleanup, render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { language } from '@/i18n'
import { PhaseReviewPage } from './stage-review'

// Pllaka e kohës te pasqyra e fazës (V250c): pa kohë të matur nuk ka "0 minuta".
const data = vi.hoisted(() => ({ review: null as unknown }))
vi.mock('@/data/app-data', () => ({ store: { now: () => new Date(2026, 11, 1, 10, 0) }, useLocalQuery: () => data.review }))

const REVIEW = { name: 'Faza 1', template: null, first: '2026-10-25', last: '2026-11-22', finished: true, next: null, done: 4, planned: 16, minutes: 0, records: 0, stronger: [], same: [], muscles: [], body: [] }

function renderPhase(minutes: number) {
  data.review = { ...REVIEW, minutes }
  render(<RouterProvider router={createMemoryRouter([{ path: '/faza/:blockId', element: <PhaseReviewPage /> }], { initialEntries: ['/faza/1'] })} />)
}

afterEach(() => {
  cleanup()
  language.set('sq')
})

describe('PhaseReviewPage', () => {
  it('me kohë të matur del pllaka; pa të, jo, në të dyja gjuhët', () => {
    renderPhase(45)
    expect(screen.getByText('Minuta')).toBeInTheDocument()
    cleanup()
    renderPhase(0)
    expect(screen.getByText('Stërvitje')).toBeInTheDocument()
    expect(screen.queryByText(/^(Minuta|Orë)$/)).not.toBeInTheDocument()
    cleanup()
    language.set('en')
    renderPhase(0)
    expect(screen.queryByText(/^(Minutes|Hours)$/)).not.toBeInTheDocument()
  })
})
