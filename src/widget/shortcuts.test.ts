/// <reference types="node" />
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { matchRoutes } from 'react-router'
import { routes } from '@/router'
import { type OpenDeps, openRoute, SHORTCUT_ACTIONS } from './widget-sync'

// Roja e shkurtoreve të ikonës (V193): `shortcuts.xml` është një skedar i Android-it që as TypeScript-i, as Gradle-i nuk
// e lidhin me JS-in. Një etiketë pa anglishte, një veprim që openRoute nuk e njeh ose një shkurtore drejt te
// MainActivity (që e mbyll faqen e hapur) duken vetëm në telefon; kjo provë i kap këtu.

const MAIN = join(process.cwd(), 'android/app/src/main')
const read = (path: string) => readFileSync(join(MAIN, path), 'utf8')
const parse = (path: string) => {
  const parsed = new DOMParser().parseFromString(read(path), 'text/xml')
  if (parsed.querySelector('parsererror')) throw new Error(`${path} nuk lexohet: ${parsed.querySelector('parsererror')?.textContent}`)
  return parsed
}
const android = (element: Element | null | undefined, name: string) => element?.getAttribute(`android:${name}`) ?? null
const strings = (folder: string) => new Map([...parse(`res/${folder}/strings.xml`).querySelectorAll('string')].map((entry) => [entry.getAttribute('name') ?? '', entry.textContent ?? '']))

const sq = strings('values')
const en = strings('values-en')
const manifest = parse('AndroidManifest.xml')
const activity = (name: string) => [...manifest.querySelectorAll('activity')].find((entry) => android(entry, 'name') === name)
const shortcuts = [...parse('res/xml/shortcuts.xml').querySelectorAll('shortcut')].map((entry) => {
  const intents = [...entry.querySelectorAll('intent')]
  const extras = [...entry.querySelectorAll('extra')]
  const label = (name: string) => (android(entry, name) ?? '').replace('@string/', '')
  return {
    id: android(entry, 'shortcutId') ?? '',
    intents: intents.map((intent) => ({ action: android(intent, 'action'), app: android(intent, 'targetPackage'), target: android(intent, 'targetClass') })),
    extras: extras.map((extra) => ({ name: android(extra, 'name'), value: android(extra, 'value') })),
    short: label('shortcutShortLabel'),
    long: label('shortcutLongLabel'),
    icon: (android(entry, 'icon') ?? '').replace('@drawable/', ''),
  }
})
const java = read('java/al/traininghub/app/ShortcutActivity.java')

describe('shkurtoret e ikonës te Android-i', () => {
  it('janë katër veprimet e JS-it, dhe ShortcutActivity pranon vetëm ato', () => {
    expect(shortcuts.map((shortcut) => shortcut.id)).toEqual([...SHORTCUT_ACTIONS])
    const accepted = java.match(/Arrays\.asList\(([^)]*)\)/)?.[1].match(/"(\w+)"/g)?.map((text) => text.slice(1, -1))
    expect(accepted).toEqual([...SHORTCUT_ACTIONS])
  })

  it('çdo shkurtore kalon nga ShortcutActivity me një extra të vetme, veprimin e vet', () => {
    const extra = java.match(/EXTRA_SHORTCUT = "([^"]+)"/)?.[1]
    for (const { id, intents, extras } of shortcuts) {
      expect(intents, id).toEqual([{ action: 'android.intent.action.VIEW', app: 'al.traininghub.app', target: 'al.traininghub.app.ShortcutActivity' }])
      expect(extras, id).toEqual([{ name: extra, value: id }])
    }
  })

  it('openRoute e njeh çdo veprim, dhe rruga e tij ekziston', async () => {
    const deps: OpenDeps = { openSession: async () => null, canStart: async () => true, needsRestChoice: async () => false, start: async () => undefined, addFood: async () => '/ushqimi/shto/lunch' }
    const expected: Record<string, string> = { start: '/seanca', food: '/ushqimi/shto/lunch', weigh: '/progresi/matja', photo: '/progresi/fotot?kamera=front' }
    for (const action of SHORTCUT_ACTIONS) {
      const route = await openRoute(action, deps)
      expect(route).toBe(expected[action])
      expect(matchRoutes(routes, route)?.at(-1)?.route.path ?? '*', route).not.toBe('*')
    }
  })

  it('manifesti: shkurtoret te aktiviteti i launcher-it, dhe hapi pa pamje në detyrën e vet', () => {
    const launcher = [...manifest.querySelectorAll('activity')].filter((entry) => [...entry.querySelectorAll('category')].some((category) => android(category, 'name') === 'android.intent.category.LAUNCHER'))
    expect(launcher.map((entry) => android(entry, 'name'))).toEqual(['.MainActivity'])
    const meta = [...launcher[0].querySelectorAll('meta-data')].find((entry) => android(entry, 'name') === 'android.app.shortcuts')
    expect(android(meta, 'resource')).toBe('@xml/shortcuts')
    // Pa singleTask, MainActivity do të hapej e dyta mbi të parën.
    expect(android(launcher[0], 'launchMode')).toBe('singleTask')
    const step = activity('.ShortcutActivity')
    // Pa afinitet bosh, CLEAR_TASK i shkurtores do ta mbyllte faqen e hapur të app-it.
    expect(step?.getAttribute('android:taskAffinity')).toBe('')
    expect(android(step, 'theme')).toBe('@android:style/Theme.NoDisplay')
    expect([android(step, 'noHistory'), android(step, 'excludeFromRecents'), android(step, 'exported')]).toEqual(['true', 'true', 'true'])
    expect(java).toMatch(/^\s*finish\(\);$/m)
    // Komenti e përmend flamurin; kodi nuk e vendos kurrë.
    expect(java.replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '')).not.toContain('CLEAR_TASK')
  })

  it.each([
    ['shqip', sq, { start: ['Fillo', 'Fillo stërvitjen'], food: ['Ushqim', 'Shto ushqim'], weigh: ['Pesha', 'Shëno peshën'], photo: ['Foto', 'Foto progresi'] }],
    ['anglisht', en, { start: ['Start', 'Start workout'], food: ['Food', 'Add food'], weigh: ['Weight', 'Log weight'], photo: ['Photo', 'Progress photo'] }],
  ])('etiketat %s, brenda gjatësive që këshillon Android-i', (_language, texts, expected) => {
    expect(Object.fromEntries(shortcuts.map(({ id, short, long }) => [id, [texts.get(short), texts.get(long)]]))).toEqual(expected)
    for (const { short, long } of shortcuts) {
      expect((texts.get(short) ?? '').length).toBeLessThanOrEqual(10)
      expect((texts.get(long) ?? '').length).toBeLessThanOrEqual(25)
    }
  })

  it('ikonat: adaptive nga Android 8, e thjeshtë për 7.1, me të njëjtin simbol, ngjyrat e ikonës së app-it dhe pa tint', () => {
    for (const { id, icon } of shortcuts) {
      expect(icon).toBe(`ic_shortcut_${id}`)
      const adaptive = parse(`res/drawable-anydpi-v26/${icon}.xml`)
      expect(adaptive.documentElement.tagName).toBe('adaptive-icon')
      expect(android(adaptive.querySelector('background'), 'drawable')).toBe('@color/ic_launcher_background')
      const foreground = (android(adaptive.querySelector('foreground'), 'drawable') ?? '').replace('@drawable/', '')
      const files = [`res/drawable-anydpi-v26/${icon}.xml`, `res/drawable/${foreground}.xml`, `res/drawable/${icon}.xml`]
      for (const file of files) {
        expect(existsSync(join(MAIN, file)), file).toBe(true)
        expect(read(file), file).not.toMatch(/android:tint|\?attr\/|#[0-9A-Fa-f]{6}/)
      }
      const lines = files.slice(1).map((file) => [...parse(file).querySelectorAll('path')].filter((path) => android(path, 'strokeColor') === '@color/ic_launcher_line'))
      expect(lines.map((paths) => paths.length), id).toEqual([1, 1])
      expect(android(lines[0][0], 'pathData'), id).toBe(android(lines[1][0], 'pathData'))
    }
  })
})
