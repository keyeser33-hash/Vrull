// Sinjali i "Mbyll ditën" (V165): "U krye" njofton dëgjuesit këtu, si `training-saved.ts`, pa lidhje mes ekranit dhe
// atyre që veprojnë pas tij (kopja automatike). Dëgjuesit nuk priten.

const listeners = new Set<() => void>()

/** Regjistron një dëgjues; kthen funksionin që e heq. */
export function onDayClosed(listener: () => void): () => void {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

export function dayClosed() {
  for (const listener of listeners) listener()
}
