// Roja e zemrës së seancës nga ora (V131): mostrat dhe përmbledhja (`_session_hr`) rrinë te telefoni. Asnjë kod i miqve,
// i raportit PDF, i AI-së, i ndarjes, i Edge Functions ose i mentorit nuk i lexon: as tabelën, as `@/watch`, as llojin.
// Si `src/health/privacy-guard.test.ts`.

const FIXED = import.meta.glob(
  [
    '/src/ai/**/*.{ts,tsx}',
    '/src/friends/**/*.{ts,tsx}',
    '/src/report/**/*.{ts,tsx}',
    '/src/share/**/*.{ts,tsx}',
    '/src/data/friends.ts',
    '/src/data/profile-card.ts',
    '/supabase/functions/**/*.ts',
  ],
  { query: '?raw', import: 'default', eager: true },
) as Record<string, string>

const ALL = import.meta.glob(['/src/**/*.{ts,tsx}', '!/src/**/*.test.*'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>

// Skedarët që e kanë leximin si pronë: moduli, skema lokale dhe fshirja e llogarisë, nisja e regjistrimit, dhe ekranet që e tregojnë.
const OWNERS = [
  /^\/src\/watch\//,
  /^\/src\/i18n\//,
  /^\/src\/data\/(db|app-data|account)\.ts$/,
  /^\/src\/routes\/(session|session-summary|history|settings|settings-watch)\.tsx$/,
]

const LEAK = /_session_hr|SessionHr|@\/watch|data\/watch|useLiveHeartRate/

/** Skedarët që e përmendin, nga një përmbledhje shtigje → tekst. */
export const leaks = (files: Record<string, string>) => Object.entries(files).filter(([, text]) => LEAK.test(text)).map(([path]) => path)

const mentorFiles = () => Object.fromEntries(Object.entries(ALL).filter(([path, text]) => /mentor/i.test(text) && !OWNERS.some((owner) => owner.test(path))))

describe('privatësia e zemrës së seancës', () => {
  it('miqtë, raporti, AI-ja, ndarja dhe Edge Functions nuk e përmendin', () => {
    expect(leaks(FIXED)).toEqual([])
  })

  it('asnjë skedar që përmend mentorin nuk e përmend', () => {
    expect(leaks(mentorFiles())).toEqual([])
  })

  it('vetëm pronarët e importojnë nga ekranet dhe të dhënat', () => {
    const outside = Object.entries(ALL).filter(([path, text]) => LEAK.test(text) && !OWNERS.some((owner) => owner.test(path)))
    expect(outside.map(([path]) => path)).toEqual([])
  })

  it('roja e kap një skedar që e përmend', () => {
    expect(leaks({ '/src/report/month.ts': "import { x } from '@/watch/summary'" })).toEqual(['/src/report/month.ts'])
    expect(leaks({ '/src/friends/card.ts': 'db._session_hr.toArray()' })).toEqual(['/src/friends/card.ts'])
    expect(leaks({ '/supabase/functions/x/index.ts': 'SessionHr' })).toHaveLength(1)
    expect(leaks({ '/src/report/month.ts': "import { x } from '@/data/weight'" })).toEqual([])
  })

  it('roja sheh skedarët (nuk kalon bosh)', () => {
    expect(Object.keys(FIXED).length).toBeGreaterThan(5)
    expect(Object.keys(ALL).length).toBeGreaterThan(100)
  })
})
