import { clearSavedWeather, fetchMaxTemperature, markWeatherFailed, RETRY_AFTER_MS, searchPlaces, weatherExtraMl, weatherRetryAllowed, type Place } from './weather'

// Moti pa UI (V127, docs/research/uji-moti.md): kërkimi i qyteteve, temperatura maksimale e ditës, shtesa e ujit dhe
// ruajtja në telefon (një thirrje në ditë). Çdo gabim i rrjetit kthen null, kurrë përjashtim.

const json = (body: unknown, ok = true) => ({ ok, json: async () => body }) as Response
const TIRANA: Place = { name: 'Tiranë', lat: 41.33, lon: 19.82, country: 'Shqipëri', admin1: 'Tirana' }

function memoryStorage() {
  const map = new Map<string, string>()
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
  }
}

describe('weatherExtraMl', () => {
  it('asnjë shtesë deri në 25 °C', () => {
    for (const t of [-10, 0, 20, 25]) expect(weatherExtraMl(t)).toBe(0)
  })
  it('100 ml për gradë mbi 25 °C, rrumbullakuar në 250 ml', () => {
    expect(weatherExtraMl(26)).toBe(0)
    expect(weatherExtraMl(28)).toBe(250)
    expect(weatherExtraMl(31)).toBe(500)
    expect(weatherExtraMl(33)).toBe(750)
  })
  it('kufi sipër 1 000 ml', () => {
    expect(weatherExtraMl(36)).toBe(1000)
    expect(weatherExtraMl(48)).toBe(1000)
  })
  it('vlera e pavlefshme nuk jep shtesë', () => {
    expect(weatherExtraMl(Number.NaN)).toBe(0)
  })
})

describe('searchPlaces', () => {
  it('thërret gjeokodimin me gjuhën dhe kthen emrin, koordinatat, shtetin dhe rajonin', async () => {
    const fetcher = vi.fn(async (_url: string) => json({ results: [{ name: 'Tiranë', latitude: 41.33, longitude: 19.82, country: 'Shqipëri', admin1: 'Tirana', id: 1 }, { name: 'Tirana', latitude: 1, longitude: 2 }] }))
    const places = await searchPlaces('Tiran', 'sq', fetcher)
    const url = new URL(String(fetcher.mock.calls[0][0]))
    expect(url.origin + url.pathname).toBe('https://geocoding-api.open-meteo.com/v1/search')
    expect(url.searchParams.get('name')).toBe('Tiran')
    expect(url.searchParams.get('count')).toBe('5')
    expect(url.searchParams.get('language')).toBe('sq')
    expect(url.searchParams.get('format')).toBe('json')
    expect(places).toEqual([TIRANA, { name: 'Tirana', lat: 1, lon: 2, country: '', admin1: '' }])
  })
  it('pa përputhje (results mungon) ose kërkim shumë i shkurtër: listë bosh, pa thirrje', async () => {
    expect(await searchPlaces('Xyzxyz', 'en', async () => json({}))).toEqual([])
    const fetcher = vi.fn()
    expect(await searchPlaces(' a ', 'en', fetcher)).toEqual([])
    expect(fetcher).not.toHaveBeenCalled()
  })
  it('gabimi i rrjetit ose përgjigje e keqe: null', async () => {
    expect(await searchPlaces('Tirana', 'sq', async () => { throw new Error('offline') })).toBeNull()
    expect(await searchPlaces('Tirana', 'sq', async () => json({}, false))).toBeNull()
    expect(await searchPlaces('Tirana', 'sq', async () => json('çfarëdo'))).toEqual([])
  })
  it('hedh poshtë rreshtat me koordinata ose emër të pavlefshëm', async () => {
    const places = await searchPlaces('Tirana', 'sq', async () => json({ results: [{ name: 'X', latitude: 95, longitude: 0 }, { name: '', latitude: 1, longitude: 1 }, { name: 'Mirë', latitude: 1, longitude: 1 }] }))
    expect(places?.map((place) => place.name)).toEqual(['Mirë'])
  })
})

describe('fetchMaxTemperature', () => {
  it('lexon temperaturën maksimale të ditës nga parashikimi', async () => {
    const fetcher = vi.fn(async (_url: string) => json({ daily: { time: ['2026-12-06'], temperature_2m_max: [31.4] } }))
    expect(await fetchMaxTemperature(TIRANA, '2026-12-06', fetcher)).toBe(31.4)
    const url = new URL(String(fetcher.mock.calls[0][0]))
    expect(url.origin + url.pathname).toBe('https://api.open-meteo.com/v1/forecast')
    expect(url.searchParams.get('latitude')).toBe('41.33')
    expect(url.searchParams.get('longitude')).toBe('19.82')
    expect(url.searchParams.get('daily')).toBe('temperature_2m_max')
    expect(url.searchParams.get('timezone')).toBe('auto')
    expect(url.searchParams.get('start_date')).toBe('2026-12-06')
    expect(url.searchParams.get('end_date')).toBe('2026-12-06')
    expect(url.searchParams.has('forecast_days')).toBe(false)
  })
  it('përgjigje me një ditë tjetër (qytet në zonë tjetër kohore): merret vlera e vetme', async () => {
    expect(await fetchMaxTemperature(TIRANA, '2026-12-07', async () => json({ daily: { time: ['2026-12-06'], temperature_2m_max: [20] } }))).toBe(20)
  })
  it('disa ditë: vlera e datës; pa datën: null', async () => {
    const body = { daily: { time: ['2026-12-05', '2026-12-06'], temperature_2m_max: [10, 33] } }
    expect(await fetchMaxTemperature(TIRANA, '2026-12-06', async () => json(body))).toBe(33)
    expect(await fetchMaxTemperature(TIRANA, '2026-12-07', async () => json(body))).toBeNull()
  })
  it('vlerë që mungon ose gabim: null', async () => {
    expect(await fetchMaxTemperature(TIRANA, '2026-12-06', async () => json({ daily: { time: ['2026-12-06'], temperature_2m_max: [null] } }))).toBeNull()
    expect(await fetchMaxTemperature(TIRANA, '2026-12-06', async () => json({}))).toBeNull()
    expect(await fetchMaxTemperature(TIRANA, '2026-12-06', async () => { throw new Error('offline') })).toBeNull()
    expect(await fetchMaxTemperature(TIRANA, '2026-12-06', async () => json({}, false))).toBeNull()
  })
})

describe('afati i rrjetit', () => {
  afterEach(() => vi.useRealTimers())
  const hanging = () => new Promise<Response>(() => {})

  it('thirrja që nuk kthehet pas 8 s jep null (parashikim dhe kërkim) dhe ndërpret sinjalin', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    let signal: AbortSignal | undefined
    const forecast = fetchMaxTemperature(TIRANA, '2026-12-06', (_url, given) => {
      signal = given
      return hanging()
    })
    await vi.advanceTimersByTimeAsync(7999)
    expect(signal?.aborted).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    expect(await forecast).toBeNull()
    expect(signal?.aborted).toBe(true)
    const search = searchPlaces('Tirana', 'sq', hanging)
    await vi.advanceTimersByTimeAsync(8000)
    expect(await search).toBeNull()
  })
  it('trupi që nuk vjen mbaron me afat', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const search = searchPlaces('Tirana', 'sq', async () => ({ ok: true, json: () => new Promise(() => {}) }) as unknown as Response)
    await vi.advanceTimersByTimeAsync(8000)
    expect(await search).toBeNull()
  })
})

describe('riprovimi pas dështimit', () => {
  it('pas një dështimi 30 minuta pa thirrje, pastaj lejohet', () => {
    const storage = memoryStorage()
    expect(weatherRetryAllowed(storage, 1_000_000)).toBe(true)
    markWeatherFailed(storage, 1_000_000)
    expect(weatherRetryAllowed(storage, 1_000_000 + RETRY_AFTER_MS - 1)).toBe(false)
    expect(weatherRetryAllowed(storage, 1_000_000 + RETRY_AFTER_MS)).toBe(true)
  })
  it('ndërrimi i qytetit e heq shenjën; ruajtja e prishur lejon', () => {
    const storage = memoryStorage()
    markWeatherFailed(storage, 5)
    clearSavedWeather(storage)
    expect(weatherRetryAllowed(storage, 6)).toBe(true)
    storage.setItem('th-weather-failed', 'prishur')
    expect(weatherRetryAllowed(storage, 6)).toBe(true)
  })
})
