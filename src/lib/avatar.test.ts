import { AVATAR_MAX_BYTES, AVATAR_MAX_CHARS, AVATAR_PREFIX, dataUrlBytes, encodeAvatar, fitsAvatar, isAvatar, squareCrop } from './avatar'

// Fotoja e profilit (V116): prerja dhe kufiri 12 KB / 16 000 shenja.
const url = (chars: number) => AVATAR_PREFIX + 'A'.repeat(chars - AVATAR_PREFIX.length)

describe('prerja katrore', () => {
  it('merr katrorin në qendër të imazhit', () => {
    expect(squareCrop(400, 300)).toEqual({ x: 50, y: 0, side: 300 })
    expect(squareCrop(300, 500)).toEqual({ x: 0, y: 100, side: 300 })
    expect(squareCrop(128, 128)).toEqual({ x: 0, y: 0, side: 128 })
  })
})

describe('kufiri i fotos', () => {
  it('bajtët numërohen pa shenjat "=" të base64', () => {
    expect(dataUrlBytes(`${AVATAR_PREFIX}QUJD`)).toBe(3)
    expect(dataUrlBytes(`${AVATAR_PREFIX}QUI=`)).toBe(2)
    expect(dataUrlBytes(`${AVATAR_PREFIX}QQ==`)).toBe(1)
  })

  it('pranon deri 16 000 shenja dhe jo më shumë', () => {
    expect(isAvatar(url(AVATAR_MAX_CHARS))).toBe(true)
    expect(isAvatar(url(AVATAR_MAX_CHARS + 1))).toBe(false)
  })

  it('refuzon çdo gjë që s’është data URL JPEG me base64', () => {
    expect(isAvatar('data:image/png;base64,AAAA')).toBe(false)
    expect(isAvatar('https://example.com/a.jpg')).toBe(false)
    expect(isAvatar(`${AVATAR_PREFIX}<script>`)).toBe(false)
    expect(isAvatar(null)).toBe(false)
    expect(isAvatar(42)).toBe(false)
  })

  it('12 KB bajtë janë më shumë se 16 000 shenja: vlen kufiri më i ngushtë', () => {
    expect(Math.ceil((AVATAR_MAX_BYTES * 4) / 3) + AVATAR_PREFIX.length).toBeGreaterThan(AVATAR_MAX_CHARS)
    expect(fitsAvatar(url(AVATAR_MAX_CHARS))).toBe(true)
    expect(dataUrlBytes(url(AVATAR_MAX_CHARS))).toBeLessThanOrEqual(AVATAR_MAX_BYTES)
  })
})

describe('kodimi', () => {
  it('ul cilësinë derisa foto hyn në kufi', () => {
    const tried: number[] = []
    const result = encodeAvatar((quality) => {
      tried.push(quality)
      return quality > 0.6 ? url(AVATAR_MAX_CHARS + 500) : url(9000)
    })
    expect(tried).toEqual([0.9, 0.85, 0.8, 0.75, 0.7, 0.65, 0.6])
    expect(result).toBe(url(9000))
  })

  it('kthen null kur as cilësia më e ulët nuk mjafton', () => {
    expect(encodeAvatar(() => url(AVATAR_MAX_CHARS + 1))).toBeNull()
  })

  it('një foto që hyn me cilësinë e parë nuk provohet më', () => {
    const render = vi.fn(() => url(5000))
    expect(encodeAvatar(render)).toBe(url(5000))
    expect(render).toHaveBeenCalledTimes(1)
  })
})
