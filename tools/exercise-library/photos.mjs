// Fotot e ushtrimeve të Shortcut to Size dhe të shablloneve, dhe të shtrirjeve (V191; program/stretches.ts) dhe të ngrohjes (V229; program/warmup-moves.ts), fillimi 0.jpg dhe
// fundi 1.jpg, të paketuara në app që të shfaqen pa internet (SPEC §0.3a, "Fotot e ushtrimeve"; V10). Burimi: free-exercise-db (github.com/yuhonas/free-exercise-db,
// Unlicense, domain publik), në të njëjtin commit si library.json. Për çdo ushtrim të programit me ID
// në bibliotekë merret foto e parë (0.jpg, 850 × 567), bëhet bardh e zi dhe 640 px e gjerë (JPEG 72,
// pa metadata, me ImageMagick), dhe shkruhet te public/exercise-photos/<id>.jpg. Fotot e ushtrimeve
// të tjera i merr app-i nga i njëjti commit kur ka internet dhe i ruan në telefon (lib/exercise-photo.ts).
//
// Përdorimi: node tools/exercise-library/photos.mjs   (kërkon internet dhe `convert` të ImageMagick)
// Shkruan public/exercise-photos/ dhe src/program/exercise-photos.json (lista që app-i di se i ka).
import { execFileSync } from 'node:child_process'
import { mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../../', import.meta.url))
const { source } = JSON.parse(readFileSync(join(root, 'src/program/library.json'), 'utf8'))
const commit = source.replace(/^free-exercise-db@/, '')
if (!/^[0-9a-f]{40}$/.test(commit)) throw new Error(`Commit-i i bibliotekës nuk lexohet: ${source}`)

// Node 22 i heq vetë tipet e TypeScript-it; skedari i programit importon vetëm tipe.
const { SHORTCUT_TO_SIZE } = await import(join(root, 'src/program/shortcut-to-size.ts'))
// Edhe ushtrimet e shablloneve (V101), që programet sipas nivelit të kenë fotot pa internet. templates.ts
// importon vlera nga skedarë pa prapashtesë, ndaj ID-të lexohen nga teksti i tij (`['ID', setet, pushimi, …]`);
// templates.test.ts kontrollon që lista e app-it i ka të gjitha.
const templates = readFileSync(join(root, 'src/program/templates.ts'), 'utf8')
const templateIds = [...templates.matchAll(/\['([A-Za-z0-9_()-]+)', \d+, \d+,/g)].map((match) => match[1])
const { STRETCHES } = await import(join(root, 'src/program/stretches.ts'))
const stretchIds = STRETCHES.map((stretch) => stretch.id)
// Lëvizjet e ngrohjes me hapa (V229); skedari i tij importon vlera pa prapashtesë, ndaj ID-të lexohen nga teksti.
const warmupIds = [...readFileSync(join(root, 'src/program/warmup-moves.ts'), 'utf8').matchAll(/\{ id: '([A-Za-z0-9_()-]+)', name:/g)].map((match) => match[1])
const ids = [...new Set([...SHORTCUT_TO_SIZE.exercises.map((exercise) => exercise.libraryId).filter(Boolean), ...templateIds, ...stretchIds, ...warmupIds])].sort()

const out = join(root, 'public/exercise-photos')
rmSync(out, { recursive: true, force: true })
mkdirSync(out, { recursive: true })
const work = join(out, '.download')
mkdirSync(work)

// Foto e fillimit: `<id>.jpg`; foto e fundit e lëvizjes (V58): `<id>-end.jpg`.
const FRAMES = [
  ['0', (id) => `${id}.jpg`],
  ['1', (id) => `${id}-end.jpg`],
]
for (const id of ids) {
  for (const [frame, name] of FRAMES) {
    const url = `https://raw.githubusercontent.com/yuhonas/free-exercise-db/${commit}/exercises/${encodeURIComponent(id)}/${frame}.jpg`
    const response = await fetch(url)
    if (!response.ok) throw new Error(`${id}: ${response.status} ${url}`)
    const original = join(work, `${id}-${frame}.jpg`)
    writeFileSync(original, Buffer.from(await response.arrayBuffer()))
    execFileSync('convert', [original, '-strip', '-colorspace', 'Gray', '-resize', '640x', '-quality', '72', '-interlace', 'JPEG', join(out, name(id))])
  }
}
rmSync(work, { recursive: true, force: true })

writeFileSync(
  join(out, 'SOURCE.txt'),
  `Fotot e ushtrimeve dhe të shtrirjeve: free-exercise-db (https://github.com/yuhonas/free-exercise-db), commit ${commit}.\n` +
    'Unlicense: domain publik. Fillimi (0.jpg) dhe fundi i lëvizjes (1.jpg, <id>-end.jpg), bardh e zi dhe 640 px nga tools/exercise-library/photos.mjs.\n',
)
const bytes = ids.reduce((total, id) => total + statSync(join(out, `${id}.jpg`)).size + statSync(join(out, `${id}-end.jpg`)).size, 0)
writeFileSync(join(root, 'src/program/exercise-photos.json'), JSON.stringify({ source, ids }, null, 2) + '\n')
console.log(`${readdirSync(out).length - 1} foto (fillimi dhe fundi), ${(bytes / 1024).toFixed(0)} kB → ${out}`)
