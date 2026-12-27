/// <reference types="node" />
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { currentI18n } from '@/i18n'
import { type OpenDeps, openRoute } from './widget-sync'
import { type FrameInput, widgetSnapshotOf } from './widget-state'

// Roja e widget-eve të Android-it, "Vrull sot" (V155) dhe "Uji dhe proteina" (V255): një burim që mungon, një tekst pa
// anglishte, një pamje që launcher-i nuk e vizaton dot ose një widget që nuk rivizatohet duken vetëm në telefon.

const MAIN = join(process.cwd(), 'android/app/src/main')
const read = (path: string) => readFileSync(join(MAIN, path), 'utf8')
const parse = (path: string) => {
  const parsed = new DOMParser().parseFromString(read(path), 'text/xml')
  if (parsed.querySelector('parsererror')) throw new Error(`${path} nuk lexohet: ${parsed.querySelector('parsererror')?.textContent}`)
  return parsed
}
const android = (element: Element | null | undefined, name: string) => element?.getAttribute(`android:${name}`) ?? null
const java = (name: string) => read(`java/al/traininghub/app/${name}.java`)
const code = (text: string) => text.replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '')

/** Emrat e një lloji burimi: skedarët e dosjes, ose hyrjet te values. */
function resources(type: string): Set<string> {
  const files = readdirSync(join(MAIN, 'res'))
    .filter((folder) => folder.split('-')[0] === type)
    .flatMap((folder) => readdirSync(join(MAIN, 'res', folder)).map((file) => file.split('.')[0]))
  const values = readdirSync(join(MAIN, 'res/values')).flatMap((file) => [...parse(`res/values/${file}`).querySelectorAll(type)].map((entry) => entry.getAttribute('name') ?? ''))
  return new Set([...files, ...values])
}
const ids = (layout: string) => new Set([...read(`res/layout/${layout}.xml`).matchAll(/"@\+id\/(\w+)"/g)].map((match) => match[1]))

/** Trupi i një metode (4 hapësira para saj). */
const method = (source: string, signature: RegExp) => source.match(new RegExp(`${signature.source}[\\s\\S]*?\\n {4}\\}`))?.[0] ?? ''
const fuelSource = code(java('FuelWidgetProvider'))
const fuel = {
  source: fuelSource,
  build: method(fuelSource, /private static RemoteViews build\(/),
  columns: method(fuelSource, /private static void columns\(/),
  rows: method(fuelSource, /private static void rows\(/),
}

const manifest = parse('AndroidManifest.xml')
const widgets = [...manifest.querySelectorAll('receiver')].flatMap((receiver) => {
  const meta = [...receiver.querySelectorAll('meta-data')].find((entry) => android(entry, 'name') === 'android.appwidget.provider')
  return meta ? [{ name: (android(receiver, 'name') ?? '').slice(1), label: android(receiver, 'label'), exported: android(receiver, 'exported'), info: (android(meta, 'resource') ?? '').replace('@xml/', '') }] : []
})

describe('widget-et te Android-i', () => {
  it('janë dy, secili me emrin, pamjen e parë dhe shembullin e vet', () => {
    expect(widgets.map((widget) => [widget.name, widget.label, widget.exported, widget.info])).toEqual([
      ['HomeWidgetProvider', '@string/widget_home_label', 'false', 'widget_home_info'],
      ['FuelWidgetProvider', '@string/widget_fuel_label', 'false', 'widget_fuel_info'],
    ])
    const fuel = parse('res/xml/widget_fuel_info.xml').documentElement
    expect(['targetCellWidth', 'targetCellHeight', 'minWidth', 'minHeight'].map((name) => android(fuel, name))).toEqual(['2', '1', '110dp', '40dp'])
    // Të njëjtat kufij te FuelWidgetProvider, që zgjedh pamjen sipas madhësisë.
    expect(java('FuelWidgetProvider')).toMatch(/MIN_WIDTH_DP = 110;\s+private static final int MIN_HEIGHT_DP = 40;/)
  })

  it('çdo rivizatim i prek të gjithë: renderAll i mban të dy, dhe askush nuk vizaton vetëm njërin', () => {
    const provider = code(java('HomeWidgetProvider'))
    const renderAll = provider.match(/static void renderAll\(Context context\) \{[\s\S]*?\n {4}\}/)?.[0] ?? ''
    for (const { name } of widgets) {
      expect(renderAll, name).toContain(`${name}.class`)
      expect(code(java(name)), name).toMatch(/onUpdate\([^)]*\) \{\s+(HomeWidgetProvider\.)?renderAll\(context\);/)
    }
    // Jashtë widget-eve thirret vetëm renderAll.
    const others = readdirSync(join(MAIN, 'java/al/traininghub/app')).filter((file) => file.endsWith('.java') && !/WidgetProvider/.test(file))
    for (const file of others) expect(code(java(file.replace('.java', ''))), file).not.toMatch(/WidgetProvider\.render\(|updateAppWidget/)
  })

  it('prekjet: kod i veçantë për çdo PendingIntent, dhe proteina hap Ushqimin', async () => {
    const codes = [...java('HomeWidgetProvider').matchAll(/int REQUEST_\w+ = (\d+);/g)].map((match) => match[1])
    expect(codes.length).toBeGreaterThanOrEqual(6)
    expect(new Set(codes).size).toBe(codes.length)
    const action = java('HomeWidgetState').match(/ACTION_NUTRITION = "(\w+)"/)?.[1]
    expect(action).toBe('nutrition')
    expect(await openRoute(action as 'nutrition', {} as OpenDeps)).toBe('/ushqimi')
  })

  it('layout-et: vetëm pamje që lejon RemoteViews, dhe çdo burim që përmendet ekziston', () => {
    const files = ['layout', 'xml', 'drawable'].flatMap((folder) => readdirSync(join(MAIN, 'res', folder)).filter((file) => /widget_/.test(file)).map((file) => `res/${folder}/${file}`))
    expect(files).toEqual(expect.arrayContaining(['res/layout/widget_fuel_tall.xml', 'res/layout/widget_fuel_short.xml', 'res/layout/widget_fuel_preview.xml', 'res/xml/widget_fuel_info.xml']))
    const known = Object.fromEntries(['string', 'style', 'drawable', 'color', 'layout'].map((type) => [type, resources(type)]))
    for (const file of [...files, 'res/values/widget_styles.xml']) {
      for (const [, type, name] of read(file).matchAll(/"?@(string|style|drawable|color|layout)\/([\w.]+)/g)) expect(known[type].has(name), `${file}: @${type}/${name}`).toBe(true)
      if (!file.startsWith('res/layout/')) continue
      const tags = [...parse(file).querySelectorAll('*')].map((element) => element.tagName)
      expect(tags.filter((tag) => !['RelativeLayout', 'LinearLayout', 'FrameLayout', 'TextView', 'ImageView'].includes(tag)), file).toEqual([])
    }
  })

  it('id-të që plotëson FuelWidgetProvider janë saktësisht ato të layout-it të vet: kolonat dhe rreshtat', () => {
    const used = (...bodies: string[]) => [...new Set(bodies.flatMap((body) => [...body.matchAll(/[^.]R\.id\.(\w+)/g)].map((match) => match[1])))].sort()
    expect(used(fuel.build, fuel.columns)).toEqual([...ids('widget_fuel_tall')].sort())
    expect(used(fuel.build, fuel.rows)).toEqual([...ids('widget_fuel_short')].sort())
    expect(fuel.build).toMatch(/tall \? R\.layout\.widget_fuel_tall : R\.layout\.widget_fuel_short/)
    expect(fuel.build).toMatch(/if \(tall\) columns\([^)]*\);\s+else rows\(/)
  })

  it('"Uji dhe proteina": çdo zonë bën punën e vet, dhe te rreshtat ujin e shënon vetëm butoni', () => {
    const clicks = (body: string) => Object.fromEntries([...body.matchAll(/setOnClickPendingIntent\((?:android\.)?R\.id\.(\w+), HomeWidgetProvider\.(\w+)\(context(?:, HomeWidgetState\.(\w+))?\)\)/g)].map((match) => [match[1], match[3] ?? match[2]]))
    expect(clicks(fuel.build)).toEqual({ background: 'ACTION_OPEN' })
    expect(clicks(fuel.columns)).toEqual({ widget_water_area: 'waterIntent', widget_protein_area: 'ACTION_NUTRITION' })
    expect(clicks(fuel.rows)).toEqual({ widget_water_add: 'waterIntent', widget_food_area: 'ACTION_NUTRITION' })
    expect(fuel.source.match(/setOnClickPendingIntent/g)).toHaveLength(5)
  })

  it('"Uji dhe proteina": çdo zonë që preket ka 44 dp, dhe çdo numër ikonën e vet', () => {
    const dp = (element: Element, name: string) => Number((android(element, name) ?? '').replace('dp', ''))
    const styled = (name: string, item: string) => [...parse('res/values/widget_styles.xml').querySelectorAll('style')].find((style) => style.getAttribute('name') === name)?.querySelector(`item[name="android:${item}"]`)?.textContent
    const short = parse('res/layout/widget_fuel_short.xml')
    const byId = (document: Document, id: string) => [...document.querySelectorAll('*')].find((element) => android(element, 'id') === `@+id/${id}`)!
    // Pjesa majtas merr tërë lartësinë e widget-it, butoni 44 dp në të dyja drejtimet.
    expect([android(byId(short, 'widget_food_area'), 'layout_height'), android(byId(short, 'widget_food_area'), 'layout_weight')]).toEqual(['match_parent', '1'])
    const add = byId(short, 'widget_water_add')
    expect([add.getAttribute('style'), android(add, 'layout_height'), styled('VrullWidget.Button', 'layout_height')]).toEqual(['@style/VrullWidget.Button.Key', null, '44dp'])
    expect(dp(add, 'minWidth')).toBeGreaterThanOrEqual(44)
    for (const layout of ['widget_fuel_short', 'widget_fuel_tall', 'widget_fuel_preview']) {
      expect([...parse(`res/layout/${layout}.xml`).querySelectorAll('ImageView')].map((icon) => android(icon, 'src')), layout).toEqual(['@drawable/ic_widget_water', '@drawable/ic_widget_protein'])
    }
  })

  // Provën e vetë pjesës native (HomeWidgetStateTest.java) e nis Gradle te prova e Android-it; këtu ruhet që pamja e saj të jetë ajo e JS-it.
  it('pamja që provon pjesa native është ajo që shkruan JS-i sot', () => {
    const day = Date.UTC(2026, 11, 27, 9)
    const hours = (count: number) => day + count * 3_600_000
    const frame: FrameInput = {
      from: day,
      until: hours(14),
      mode: 'train',
      dayName: 'Gjoks, triceps, pulpa',
      dayNumber: 1,
      template: 'shortcut_to_size',
      trainingTime: '18:00',
      loggedSets: 0,
      sets: 30,
      protein: { eatenG: 120, targetG: 180 },
      water: { date: '2026-12-27', from: hours(-6), until: hours(18), totalMl: 1500, targetMl: 3500 },
    }
    const snapshot = widgetSnapshotOf(currentI18n(), [
      frame,
      { ...frame, from: hours(14), until: hours(42), mode: 'rest', protein: { eatenG: 30, targetG: null }, water: { date: '2026-12-28', from: hours(14), until: hours(42), totalMl: 0, targetMl: null } },
    ])
    expect(JSON.parse(readFileSync(join(process.cwd(), 'android/app/src/test/resources/widget-v1.json'), 'utf8'))).toEqual(snapshot)
  })

  it('tekstet native: çdo tekst që përkthehet është në të dyja gjuhët', () => {
    const names = (folder: string) => [...parse(`res/${folder}/strings.xml`).querySelectorAll('string')].filter((entry) => entry.getAttribute('translatable') !== 'false').map((entry) => entry.getAttribute('name')).sort()
    expect(names('values-en')).toEqual(names('values'))
  })
})

describe('pushimi te shiriti i gjendjes (V256)', () => {
  const notifier = code(java('SessionNotifier'))
  const live = notifier.match(/private static Notification liveRestNotification[\s\S]*?\n {4}\}/)?.[0] ?? ''

  it('kërkohet vetëm nga Android 16, me lejen te manifesti, dhe vetëm kur telefoni e pranon', () => {
    expect([...manifest.querySelectorAll('uses-permission')].map((entry) => android(entry, 'name'))).toContain('android.permission.POST_PROMOTED_NOTIFICATIONS')
    expect(notifier).toContain('Build.VERSION.SDK_INT >= Build.VERSION_CODES.BAKLAVA ? liveRestNotification(context, state, endsAt) : null')
    expect(live).toContain('canPostPromotedNotifications()')
    expect(live).toContain('hasPromotableCharacteristics() ? live : null')
    expect(notifier.match(/setRequestPromotedOngoing/g)).toHaveLength(1)
  })

  it('ndjek kushtet e Android-it: titull, i vazhdueshëm, pa RemoteViews, pa stil, dhe ora mbrapsht te shiriti', () => {
    for (const call of ['.setContentTitle(', '.setOngoing(true)', '.setWhen(endsAt)', '.setUsesChronometer(true)', '.setChronometerCountDown(true)']) expect(live, call).toContain(call)
    // Një tekst i shkurtër do ta zëvendësonte orën te shiriti.
    expect(live).not.toMatch(/setCustom|setStyle|setColorized|setGroupSummary|setShortCriticalText/)
  })

  it('i hequr me dorë mbetet i hequr deri te pushimi tjetër: heqja vjen, ruhet, lexohet dhe kalon te vazhdimi', () => {
    // Rregullat e vetë gjendjes: RestStateTest.java. Këtu ruhet që SessionNotifier t'i përdorë.
    expect(live).toContain('.setDeleteIntent(broadcast(context, ACTION_REST_DISMISSED, String.valueOf(endsAt)))')
    expect(code(java('SessionActionReceiver'))).toMatch(/case SessionNotifier\.ACTION_REST_DISMISSED:\s+if \(key != null\) SessionNotifier\.onRestDismissed\(context, key\);/)
    expect(method(notifier, /static void onRestDismissed\(/)).toContain('if (RestState.dismiss(rest, key)) prefs.edit().putString(KEY_REST, rest.toString()).commit();')
    expect(notifier.match(/notify\(context, ID_REST, /g)).toHaveLength(1)
    expect(method(notifier, /static void render\(/)).toMatch(/else if \(!RestState\.dismissed\(rest\)\) notify\(context, ID_REST, /)
    // Leximi i të mëparshmit dhe shkrimi i të riut nën të njëjtin LOCK.
    expect(method(notifier, /static void startRest\(/)).toMatch(/synchronized \(LOCK\) \{[^}]*RestState\.start\(object\(prefs\.getString\(KEY_REST, null\)\), endsAt, continued,[^}]*putString\(KEY_REST, rest\.toString\(\)\)\.commit\(\);\s+\}/)
    // "Ruaj setin" nis gjithnjë një pushim të ri; JS-i thotë vetë kur vazhdon të njëjtin (lib/rest-alarm.ts).
    expect(method(notifier, /private static void save\(/)).toMatch(/startRest\(\s+context,\s+restEndsAt,\s+false,/)
    expect(code(java('SessionNotificationPlugin'))).toMatch(/SessionNotifier\.startRest\(\s+getContext\(\),\s+at,\s+Boolean\.TRUE\.equals\(call\.getBoolean\("continued", false\)\),/)
  })

  it('ka të njëjtin veprim me njoftimin e zakonshëm', () => {
    const plain = notifier.match(/private static Notification restNotification[\s\S]*?\n {4}\}/)?.[0] ?? ''
    const action = '.addAction(0, texts.optString("skipRest"), broadcast(context, ACTION_SKIP_REST, null))'
    expect(live).toContain(action)
    expect(plain).toContain(action)
  })
})
