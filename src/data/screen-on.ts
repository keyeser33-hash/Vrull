import type { LocalStore } from './store'

// "Ekrani i ndezur gjatë stërvitjes" (V247): zgjedhje e këtij telefoni, e fikur në fillim.

const KEY = 'screen-on-in-workout'

export async function readScreenOn(store: LocalStore): Promise<boolean> {
  return (await store.readDevice(KEY)) === true
}

export function saveScreenOn(store: LocalStore, on: boolean): Promise<void> {
  return store.writeDevice(KEY, on)
}
