// Roja e leximeve nga Health Connect (V126): hapat, gjumi dhe zemra (`_health_days`) rrinë te telefoni. Asnjë kod i miqve,
// i raportit PDF, i AI-së, i ndarjes, i Edge Functions ose i mentorit nuk i lexon: as tabelën, as `@/health`, as llojin.
// Dosja që s'ekziston ende (src/report) është bosh dhe roja kalon; kur shtohet, roja e kap.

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

// Skedarët që e kanë leximin si pronë, ose që vetëm listojnë tabelat (skema lokale, fshirja e llogarisë), nuk janë lexues të tij.
const OWNERS = [/^\/src\/health\//, /^\/src\/i18n\//, /^\/src\/data\/(db|app-data|account)\.ts$/, /^\/src\/routes\/(today-steps|progress-health|readiness-health-note)\.tsx$/]

const LEAK = /_health_days|HealthDay|@\/health|data\/health|readHealthDays|useHealthDays/

/** Skedarët që e përmendin leximin, nga një përmbledhje shtigje → tekst. */
export const leaks = (files: Record<string, string>) => Object.entries(files).filter(([, text]) => LEAK.test(text)).map(([path]) => path)

const mentorFiles = () => Object.fromEntries(Object.entries(ALL).filter(([path, text]) => /mentor/i.test(text) && !OWNERS.some((owner) => owner.test(path))))

describe('privatësia e Health Connect', () => {
  it('miqtë, raporti, AI-ja, ndarja dhe Edge Functions nuk e përmendin', () => {
    expect(leaks(FIXED)).toEqual([])
  })

  it('asnjë skedar që përmend mentorin nuk e përmend', () => {
    expect(leaks(mentorFiles())).toEqual([])
  })

  it('roja e kap një skedar që e përmend', () => {
    expect(leaks({ '/src/report/month.ts': "import { x } from '@/health/summary'" })).toEqual(['/src/report/month.ts'])
    expect(leaks({ '/src/friends/card.ts': 'db._health_days.toArray()' })).toEqual(['/src/friends/card.ts'])
    expect(leaks({ '/supabase/functions/x/index.ts': 'HealthDay' })).toHaveLength(1)
    expect(leaks({ '/src/report/month.ts': "import { x } from '@/data/weight'" })).toEqual([])
  })

  it('roja sheh skedarët (nuk kalon bosh)', () => {
    expect(Object.keys(FIXED).length).toBeGreaterThan(5)
    expect(Object.keys(ALL).length).toBeGreaterThan(100)
  })
})
