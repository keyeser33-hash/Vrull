import { watchVersionNote } from './versions'

describe('versioni i orës kundrejt telefonit', () => {
  it('ora e vjetër: instalo versionin e ri', () => {
    expect(watchVersionNote('0.44.0', '0.45.0')).toBe('older')
    expect(watchVersionNote('0.9.0', '0.10.0')).toBe('older')
  })
  it('i njëjti version ose më i ri: asgjë', () => {
    expect(watchVersionNote('0.45.0', '0.45.0')).toBe('same')
    expect(watchVersionNote('0.46.0', '0.45.0')).toBe('newer')
  })
  it('pa version të orës ose version të prishur: i panjohur', () => {
    expect(watchVersionNote(null, '0.45.0')).toBe('unknown')
    expect(watchVersionNote('', '0.45.0')).toBe('unknown')
    expect(watchVersionNote('abc', '0.45.0')).toBe('unknown')
  })
})
