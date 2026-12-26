import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { MealSlot, NutritionDay } from '@/data/nutrition'
import { MoveMealSheet } from './move-meal-sheet'

const move = vi.hoisted(() => vi.fn())
vi.mock('@/data/app-data', () => ({ store: {} }))
vi.mock('@/data/meal-move', () => ({ moveDiaryEntries: move, sameMealOn: async () => 'lunch' }))

const slot = (meal: string, entries: { id: string }[] = []) => ({ meal, time: '08:00', entries }) as unknown as MealSlot
const breakfast = slot('breakfast_1', [{ id: 'e1' }])
const day = { date: '2026-12-25', meals: [breakfast, slot('lunch'), slot('dinner')] } as unknown as NutritionDay

/** Prekja e dytë e një gishti të shpejtë bie para se fleta të mbyllet (kontrolli i 0.64). */
it.each([/^Dreka/, /dje/i])('prekja e dyfishtë te %s i zhvendos ushqimet një herë dhe e mbyll fletën një herë', async (name) => {
  let finish = () => {}
  move.mockReset().mockImplementation(() => new Promise((resolve) => (finish = () => resolve({ undo: async () => {} }))))
  const onMoved = vi.fn()
  const onToast = vi.fn()
  const router = createMemoryRouter([{ path: '/', element: <MoveMealSheet day={day} meal={breakfast} onClose={() => {}} onMoved={onMoved} onToast={onToast} /> }])
  render(<RouterProvider router={router} />)
  await userEvent.dblClick(await screen.findByRole('button', { name }))
  await waitFor(() => expect(move).toHaveBeenCalledTimes(1))
  finish()
  await waitFor(() => expect(onToast).toHaveBeenCalledTimes(1))
  expect(move).toHaveBeenCalledTimes(1)
  expect(onMoved).toHaveBeenCalledTimes(1)
})
