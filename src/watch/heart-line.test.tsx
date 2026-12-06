import { act, render, screen } from '@testing-library/react'
import { createDatabase } from '@/data/db'
import { language } from '@/i18n/language'
import { createFakeWatch, type FakeWatch } from './fake-plugin'
import { HeartRateLine, HeartSummaryLine } from './heart-line'
import { notifySessionHr, registerSessionHr } from './store'

// Rreshtat e zemrës (V131): ritmi i gjallë te seanca (pa ngjyrë alarmi, tabular-nums) dhe përmbledhja te mbyllja e historiku.

const NOW = new Date(2026, 11, 8, 10, 0).getTime()

const watch = vi.hoisted(() => ({ plugin: null as FakeWatch | null }))
vi.mock('./native', () => ({ watchPlugin: () => watch.plugin }))

afterEach(() => {
  vi.useRealTimers()
  act(() => language.set('sq'))
  registerSessionHr(null)
  watch.plugin = null
})

describe('ritmi i gjallë te seanca', () => {
  it('tregon ritmin kur vjen ngjarja dhe e fsheh kur mostrat ndalen', async () => {
    watch.plugin = createFakeWatch()
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'], now: NOW })
    render(<HeartRateLine />)
    expect(screen.queryByText(/bpm/)).toBeNull()
    await act(async () => {
      watch.plugin!.emitHeartRate({ bpm: 142, at: NOW })
    })
    const line = screen.getByText('142 bpm')
    expect(line).toHaveClass('tabular-nums')
    expect(line.className).not.toMatch(/text-(red|danger|destructive)|ember/)
    await act(async () => {
      vi.advanceTimersByTime(31_000)
    })
    expect(screen.queryByText('142 bpm')).toBeNull()
  })

  it('një mostër e vjetër nuk tregohet; pa plugin (web) asgjë', async () => {
    watch.plugin = createFakeWatch()
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'], now: NOW })
    const view = render(<HeartRateLine />)
    await act(async () => {
      watch.plugin!.emitHeartRate({ bpm: 142, at: NOW - 60_000 })
    })
    expect(screen.queryByText(/bpm/)).toBeNull()
    view.unmount()
    watch.plugin = null
    render(<HeartRateLine />)
    expect(screen.queryByText(/bpm/)).toBeNull()
  })
})

describe('përmbledhja e zemrës', () => {
  it('"Zemra: mesatarisht 128 bpm, maksimumi 161" në dy gjuhët; asgjë pa përmbledhje', async () => {
    const db = createDatabase(`hr-${crypto.randomUUID()}`)
    registerSessionHr(db._session_hr)
    render(<HeartSummaryLine sessionId="s1" />)
    expect(screen.queryByText(/Zemra/)).toBeNull()
    await db._session_hr.put({ sessionId: 's1', avg: 128, max: 161, count: 40, from: 1, to: 2 })
    await act(async () => notifySessionHr())
    expect(await screen.findByText('Zemra: mesatarisht 128 bpm, maksimumi 161')).toBeInTheDocument()
    act(() => language.set('en'))
    expect(await screen.findByText('Heart: average 128 bpm, maximum 161')).toBeInTheDocument()
  })
})
