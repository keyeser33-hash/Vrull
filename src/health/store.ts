import type { Table } from 'dexie'
import { useEffect, useState } from 'react'
import type { HealthDay } from '@/data/db'

// Tabela lokale `_health_days` për ekranet (V126). App-i e regjistron një herë te nisja (`startData`), që ekranet të mos
// importojnë bazën drejtpërdrejt; pa regjistrim (prova, ekran pa të dhëna) lista është bosh. Ndryshimet njoftohen këtu,
// sepse `_health_days` nuk kalon nga `store` dhe `useLocalQuery` nuk i dëgjon.

let table: Table<HealthDay, string> | null = null
const listeners = new Set<() => void>()

export function registerHealthDays(source: Table<HealthDay, string> | null) {
  table = source
  notifyHealthDays()
}

export function notifyHealthDays() {
  for (const listener of listeners) listener()
}

export async function readHealthDays(): Promise<HealthDay[]> {
  return table ? table.toArray() : []
}

/** Ditët e leximit nga Health Connect; `undefined` derisa të lexohen. Rilexohet pas çdo rifreskimi. */
export function useHealthDays(): HealthDay[] | undefined {
  const [days, setDays] = useState<HealthDay[]>()
  useEffect(() => {
    let cancelled = false
    const run = () => {
      readHealthDays().then(
        (rows) => {
          if (!cancelled) setDays(rows)
        },
        () => {
          // Leximi i dështuar lë vlerën e fundit.
        },
      )
    }
    run()
    listeners.add(run)
    return () => {
      cancelled = true
      listeners.delete(run)
    }
  }, [])
  return days
}
