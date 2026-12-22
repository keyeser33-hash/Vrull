import { useEffect, useState } from 'react'
import { onAppResume } from './app-visibility'
import { localDate } from './calendar'

/**
 * Data e sotme e telefonit. Kur app-i kthehet nga sfondi pas mesnatës vlen dita e re: një ekran i mbetur hapur gjatë
 * natës nuk ruan te e djeshmja (V193: "Shëno peshën" të nesërmen gjen të njëjtin ekran të hapur).
 */
export function useToday(): string {
  const [today, setToday] = useState(() => localDate(new Date()))
  useEffect(() => onAppResume(() => setToday(localDate(new Date()))), [])
  return today
}
