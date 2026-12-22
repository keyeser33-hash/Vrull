import { copyFiles } from './copy-files'

// Porta e skedarëve (V165): vetëm native dhe Android 11+, te Documents/Vrull, pa asnjë kërkesë leje.
const native = vi.hoisted(() => ({
  isNative: true,
  sdk: 34 as number | null,
  writeFile: vi.fn(async () => ({ uri: '' })),
  deleteFile: vi.fn(async () => {}),
  rename: vi.fn(async () => {}),
  readdir: vi.fn(async () => ({ files: [{ name: 'a.json', type: 'file' }, { name: 'dosje', type: 'directory' }] })),
  requestPermissions: vi.fn(),
}))
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => native.isNative } }))
vi.mock('@capacitor/filesystem', () => ({
  Directory: { Documents: 'DOCUMENTS' },
  Encoding: { UTF8: 'utf8' },
  Filesystem: { writeFile: native.writeFile, deleteFile: native.deleteFile, rename: native.rename, readdir: native.readdir, requestPermissions: native.requestPermissions },
}))
vi.mock('./music-native', () => ({ nativeMusicBridge: { getAccess: async () => ({ granted: false, sdk: native.sdk }) } }))

describe('skedarët e kopjes', () => {
  beforeEach(() => {
    native.isNative = true
    native.sdk = 34
    vi.clearAllMocks()
  })

  it('mbështetet vetëm në telefon me API 30 e lart', async () => {
    await expect(copyFiles.supported()).resolves.toBe(true)
    native.sdk = 30
    await expect(copyFiles.supported()).resolves.toBe(true)
    native.sdk = 29
    await expect(copyFiles.supported()).resolves.toBe(false)
    native.sdk = null
    await expect(copyFiles.supported()).resolves.toBe(false)
    native.sdk = 34
    native.isNative = false
    await expect(copyFiles.supported()).resolves.toBe(false)
  })

  it('shkruan, liston dhe fshin te Documents/Vrull', async () => {
    await copyFiles.write('a.json', '{}')
    // Shkrimi i drejtpërdrejtë e pret skedarin e mirë para se të shkruajë të riun: një shkrim i ndërprerë do ta prishte.
    expect(native.writeFile).toHaveBeenCalledWith({ path: 'Vrull/a.json.tmp', data: '{}', directory: 'DOCUMENTS', encoding: 'utf8', recursive: true })
    expect(native.rename).toHaveBeenCalledWith({ from: 'Vrull/a.json.tmp', to: 'Vrull/a.json', directory: 'DOCUMENTS', toDirectory: 'DOCUMENTS' })
    await expect(copyFiles.list()).resolves.toEqual(['a.json'])
    await copyFiles.remove('a.json')
    expect(native.deleteFile).toHaveBeenCalledWith({ path: 'Vrull/a.json', directory: 'DOCUMENTS' })
    expect(native.requestPermissions).not.toHaveBeenCalled()
  })

  it('një shkrim që dështon nuk e prek skedarin e mirë dhe nuk lë gjysmën pas', async () => {
    native.writeFile.mockRejectedValueOnce(new Error('ENOSPC'))
    await expect(copyFiles.write('a.json', '{}')).rejects.toThrow('ENOSPC')
    expect(native.rename).not.toHaveBeenCalled()
    expect(native.deleteFile).toHaveBeenCalledExactlyOnceWith({ path: 'Vrull/a.json.tmp', directory: 'DOCUMENTS' })
  })
})
