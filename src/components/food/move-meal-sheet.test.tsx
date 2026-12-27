import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { MealSlot, NutritionDay } from '@/data/nutrition'
import { MoveMealSheet } from './move-meal-sheet'

const move = vi.hoisted(() => vi.fn())
const clock = vi.hoisted(() => ({ now: new Date('2026-12-25T12:00:00'), food: '2026-12-25' }))
vi.mock('@/data/app-data', async () => {
  const store = { now: () => clock.now, subscribe: () => () => {} }
  return { store, useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(store as never) }
})
vi.mock('@/data/nutrition', () => ({ currentFoodDate: async () => clock.food }))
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

async function open(date: string, now: string, food: string) {
  clock.now = new Date(now)
  clock.food = food
  move.mockReset().mockResolvedValue({ undo: async () => {} })
  const onToast = vi.fn()
  const router = createMemoryRouter([{ path: '/', element: <MoveMealSheet day={{ ...day, date }} meal={breakfast} onClose={() => {}} onMoved={() => {}} onToast={onToast} /> }])
  render(<RouterProvider router={router} />)
  await screen.findByRole('dialog')
  return onToast
}

it('nga sot: vetëm "Dje", pa "Sot"', async () => {
  await open('2026-12-25', '2026-12-25T12:00:00', '2026-12-25')
  expect(await screen.findByRole('button', { name: /^Dje, / })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /^Sot, / })).not.toBeInTheDocument()
})

it('nga një ditë e kaluar: data e ditës para saj, dhe "Sot"', async () => {
  const onToast = await open('2026-12-24', '2026-12-25T12:00:00', '2026-12-25')
  expect(await screen.findByRole('button', { name: /^E mërkurë, 23 dhjetor, / })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /^Dje, / })).not.toBeInTheDocument()
  await userEvent.click(await screen.findByRole('button', { name: /^Sot, / }))
  await waitFor(() => expect(move.mock.calls[0]?.[2]).toMatchObject({ date: '2026-12-25' }))
  await waitFor(() => expect(onToast).toHaveBeenCalled())
  expect(onToast.mock.calls[0][0]).toContain('sot')
})

it('pas mesnate, kur dita e hapur është ende dje e kalendarit: ditës para saj i thuhet data', async () => {
  const onToast = await open('2026-12-24', '2026-12-25T00:30:00', '2026-12-24')
  await userEvent.click(await screen.findByRole('button', { name: /^E mërkurë, 23 dhjetor, / }))
  await waitFor(() => expect(onToast).toHaveBeenCalled())
  expect(onToast.mock.calls[0][0]).toContain('e mërkurë, 23 dhjetor')
})
