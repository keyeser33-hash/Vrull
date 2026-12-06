// Roja e privatësisë së ciklit (V124): asnjë kod i miqve, i raportit, i AI-së, i ndarjes, i Edge Functions ose i mentorit
// nuk e lexon ciklin: as tabelën `cycle_logs`, as çelësin `cycle_tracking`, as importin e `@/cycle` ose `data/cycle`.
// Dosja që s'ekziston ende (src/report) është bosh dhe roja kalon; kur shtohet, roja e kap. Edhe migrimet: vetëm ai që
// krijon tabelën dhe çelësin i përmend (një pamje, funksion ose politikë e re që i lexon do të kalonte pa u parë).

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

const MIGRATIONS = import.meta.glob('/supabase/migrations/*.sql', { query: '?raw', import: 'default', eager: true }) as Record<string, string>
/** I vetmi migrim që e përmend ciklin: krijon `cycle_logs` dhe `user_settings.cycle_tracking` (V124). */
const CYCLE_MIGRATION = '/supabase/migrations/20261209090000_progress_deep.sql'

const ALL = import.meta.glob(['/src/**/*.{ts,tsx}', '!/src/**/*.test.*'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>

// Skedarët që e kanë ciklin si pronë, ose që vetëm listojnë tabelat (skema lokale), nuk janë lexues të tij.
const OWNERS = [/^\/src\/cycle\//, /^\/src\/data\/cycle\.ts$/, /^\/src\/i18n\//, /^\/src\/data\/(tables|db|natural-keys)\.ts$/, /^\/src\/routes\/(settings-cycle|today-cycle|readiness-cycle-note)\.tsx$/]

const LEAK = /cycle_logs|cycle_tracking|@\/cycle|data\/cycle/

/** Skedarët që e përmendin ciklin, nga një përmbledhje shtigje → tekst. */
export const leaks = (files: Record<string, string>) => Object.entries(files).filter(([, text]) => LEAK.test(text)).map(([path]) => path)

const TABLE_LEAK = /cycle_logs|cycle_tracking/

/** Migrimet që e përmendin ciklin, përveç atij që e krijon. */
export const migrationLeaks = (files: Record<string, string>) =>
  Object.entries(files)
    .filter(([path, text]) => path !== CYCLE_MIGRATION && TABLE_LEAK.test(text))
    .map(([path]) => path)

const mentorFiles = () => Object.fromEntries(Object.entries(ALL).filter(([path, text]) => /mentor/i.test(text) && !OWNERS.some((owner) => owner.test(path))))

describe('privatësia e ciklit', () => {
  it('miqtë, raporti, AI-ja, ndarja dhe Edge Functions nuk e përmendin ciklin', () => {
    expect(leaks(FIXED)).toEqual([])
  })

  it('asnjë skedar që përmend mentorin nuk e përmend ciklin', () => {
    expect(leaks(mentorFiles())).toEqual([])
  })

  it('asnjë migrim përveç atij që e krijon nuk përmend cycle_logs ose cycle_tracking', () => {
    expect(Object.keys(MIGRATIONS)).toContain(CYCLE_MIGRATION)
    expect(MIGRATIONS[CYCLE_MIGRATION]).toMatch(/create table public\.cycle_logs/)
    expect(migrationLeaks(MIGRATIONS)).toEqual([])
  })

  it('roja e migrimeve kap një pamje ose politikë të re që e lexon', () => {
    const view = { '/supabase/migrations/20270101000000_friends_view.sql': 'create view public.friend_days as select start_date from public.cycle_logs;' }
    expect(migrationLeaks({ ...MIGRATIONS, ...view })).toEqual(Object.keys(view))
    expect(migrationLeaks({ '/supabase/migrations/20270101000000_x.sql': 'select cycle_tracking from public.user_settings;' })).toHaveLength(1)
    expect(migrationLeaks({ [CYCLE_MIGRATION]: 'create table public.cycle_logs ();' })).toEqual([])
  })

  it('roja e kap një skedar që e përmend', () => {
    expect(leaks({ '/src/report/month.ts': "import { cycles } from '@/data/cycle'" })).toEqual(['/src/report/month.ts'])
    expect(leaks({ '/src/friends/card.ts': "store.all('cycle_logs')" })).toEqual(['/src/friends/card.ts'])
    expect(leaks({ '/supabase/functions/x/index.ts': 'user_settings.cycle_tracking' })).toHaveLength(1)
    expect(leaks({ '/src/report/month.ts': "import { x } from '@/data/weight'" })).toEqual([])
  })

  it('roja sheh skedarët (nuk kalon bosh)', () => {
    expect(Object.keys(FIXED).length).toBeGreaterThan(5)
    expect(Object.keys(ALL).length).toBeGreaterThan(100)
    expect(Object.keys(MIGRATIONS).length).toBeGreaterThan(20)
  })
})
