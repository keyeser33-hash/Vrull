import { renderHook } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'

const { set } = vi.hoisted(() => ({ set: vi.fn(async (_options: { on: boolean }) => undefined) }))
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => true }, registerPlugin: () => ({ set }) }))

const { keepAwake, useKeepAwake } = await import('./keep-awake')

beforeEach(() => set.mockClear())

it('dy pamje e mbajnë ekranin ndezur; fiket kur mbyllet e fundit, dhe një lëshim i dyfishtë nuk e prish numërimin', () => {
  const first = keepAwake()
  const second = keepAwake()
  first()
  first()
  expect(set.mock.calls).toEqual([[{ on: true }]])
  second()
  expect(set.mock.calls).toEqual([[{ on: true }], [{ on: false }]])
})

it('hook-u e lëshon ekranin kur pamja ndalet ose mbyllet', () => {
  const { rerender, unmount } = renderHook(({ on }) => useKeepAwake(on), { initialProps: { on: true } })
  rerender({ on: false })
  rerender({ on: true })
  unmount()
  expect(set.mock.calls.map(([options]) => options.on)).toEqual([true, false, true, false])
})
