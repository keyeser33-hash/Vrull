// Ndërlidhja mes sinkronizimit dhe indeksit: kur u ruajtën përditësime të reja të Listës (V134), indeksi rindërtohet.
const listeners = new Set<() => void>()

export function onCatalogUpdated(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function notifyCatalogUpdated() {
  listeners.forEach((listener) => listener())
}
