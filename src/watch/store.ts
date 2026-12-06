import type { Table } from 'dexie'
import { useEffect, useState } from 'react'
import type { SessionHr } from '@/data/db'
import type { WatchPlugin } from './plugin'
import { summarizeHeartRate } from './summary'

// Tabela lokale `_session_hr` (V131): përmbledhja e zemrës së çdo seance, vetëm në telefon (jashtë `TABLES`, pa
// sinkronizim; fshihet me llogarinë, `data/account.ts`). Si `health/store.ts`: app-i e regjistron një herë te nisja
// (`startData`), që ekranet të mos importojnë bazën, dhe ndryshimet njoftohen këtu. Miqtë, AI-ja, mentori dhe raporti
// nuk e lexojnë (`watch/privacy-guard.test.ts`).

let table: Table<SessionHr, string> | null = null
const listeners = new Set<() => void>()

export function registerSessionHr(source: Table<SessionHr, string> | null) {
  table = source
  notifySessionHr()
}

export function notifySessionHr() {
  for (const listener of listeners) listener()
}

export async function readSessionHr(source: Pick<Table<SessionHr, string>, 'get'> | null, sessionId: string): Promise<SessionHr | null> {
  return (await source?.get(sessionId)) ?? null
}

/**
 * Pas "Mbyll stërvitjen": merr mostrat e seancës nga plugin-i, ruan përmbledhjen kur ka mjaftueshëm mostra, dhe i
 * pastron mostrat nga telefoni (SharedPreferences). Mostrat mbeten kur përmbledhja nuk u ruajt dot. Kurrë nuk hedh gabim:
 * mbyllja e seancës nuk varet nga ora. True kur u ruajt një përmbledhje.
 */
export async function saveSessionHeart(plugin: WatchPlugin | null, target: Pick<Table<SessionHr, string>, 'put'>, sessionId: string): Promise<boolean> {
  if (!plugin) return false
  try {
    const { samples } = await plugin.heartRate({ sessionId })
    if (samples.length === 0) return false
    const summary = summarizeHeartRate(samples)
    if (summary) await target.put({ sessionId, ...summary })
    await plugin.clearHeartRate({ sessionId })
    return summary !== null
  } catch (error) {
    console.warn('Zemra e seancës', error)
    return false
  }
}

/** Përmbledhja e zemrës së seancës; `undefined` derisa të lexohet, null kur nuk ka. */
export function useSessionHr(sessionId: string): SessionHr | null | undefined {
  const [value, setValue] = useState<SessionHr | null>()
  useEffect(() => {
    let cancelled = false
    const run = () => {
      readSessionHr(table, sessionId).then(
        (row) => {
          if (!cancelled) setValue(row)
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
  }, [sessionId])
  return value
}
