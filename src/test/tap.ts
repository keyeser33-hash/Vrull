import { act, createEvent, fireEvent } from '@testing-library/react'

/**
 * Një prekje me gisht te pika `at` (ms), si e sheh roja e prekjes së dyfishtë: `pointerdown`, pastaj `click` me
 * koordinata. Koha jepet, që prova të mos varet nga shpejtësia e makinës.
 */
export async function tap(element: Element, at: number) {
  const point = { clientX: 180, clientY: 730 }
  await act(async () => {
    fireEvent.pointerDown(element, point)
    const click = createEvent.click(element, { ...point, detail: 1 })
    Object.defineProperty(click, 'timeStamp', { value: at })
    fireEvent(element, click)
  })
}
