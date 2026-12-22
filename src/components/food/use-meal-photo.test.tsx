import { act, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { serverDown } from '@/data/server-state'
import { useMealPhoto } from './use-meal-photo'

// Butoni i kamerës (V2-E2-16, V180): i fikur vetëm kur dihet që fotoja nuk shkon dot, pra pa internet ose me kufirin e mbushur.
const month = vi.hoisted(() => ({ reached: false }))
vi.mock('@/data/app-data', () => ({ store: {}, useLocalQuery: () => month.reached }))

function Camera() {
  const photo = useMealPhoto('2026-12-22', 'lunch')
  return (
    <>
      <button type="button" disabled={photo.disabled}>
        Foto
      </button>
      <p>{photo.note}</p>
    </>
  )
}
const camera = () => screen.getByRole('button', { name: 'Foto' })
const open = () =>
  render(
    <MemoryRouter>
      <Camera />
    </MemoryRouter>,
  )

describe('fotoja e pjatës', () => {
  beforeEach(() => {
    month.reached = false
    serverDown.set(false)
  })
  afterEach(() => vi.restoreAllMocks())

  it('me serverin që nuk u përgjigj herën e fundit butoni mbetet aktiv, dhe shënimi e thotë', () => {
    open()
    expect(camera()).toBeEnabled()
    act(() => serverDown.set(true))
    expect(camera()).toBeEnabled()
    expect(screen.getByText('Serveri nuk u përgjigj herën e fundit: fotoja me AI mund të presë.')).toBeInTheDocument()
  })

  it('fiket me kufirin e mbushur, dhe shënimi thotë kufirin edhe kur serveri nuk përgjigjet; fiket edhe pa internet', () => {
    month.reached = true
    serverDown.set(true)
    const { unmount } = open()
    expect(camera()).toBeDisabled()
    expect(screen.getByText('Fotoja me AI pret: kufiri i muajit u arrit.')).toBeInTheDocument()
    unmount()
    month.reached = false
    serverDown.set(false)
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    open()
    expect(camera()).toBeDisabled()
  })
})
