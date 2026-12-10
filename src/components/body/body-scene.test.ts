// @vitest-environment node
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { BODY_FILE, readBody } from '../../../tools/anatomy/read-body.mjs'
import { lookOf } from '@/body/model-look'
import { blendPaint, type BodyMeshes, type MuscleMesh, PAINT_MS, paintEase, paintTransition, parseBody, readPaint, samePaint } from './body-scene'

// GLB-ja e ngjeshur (V142): app-i i kthen kulmet Int16 në Float32 në koordinatat e trupit dhe i heq
// zhvendosjen nga nyjet, që forma sipas matjeve, pikat e zonave dhe prekja të punojnë si më parë.
const buffer = () => {
  const bytes = readFileSync(BODY_FILE)
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
}

describe('parseBody', () => {
  it('jep kulmet Float32 në koordinatat e trupit, pa zhvendosje te nyjet', async () => {
    const root = await parseBody(buffer())
    const expected = new Map((await readBody()).map((node) => [node.name, node.positions]))
    const meshes: THREE.Mesh[] = []
    root.traverse((object) => {
      if (object instanceof THREE.Mesh) meshes.push(object)
    })
    expect(meshes.map((mesh) => mesh.name).sort()).toEqual([...expected.keys()].sort())
    for (const mesh of meshes) {
      const position = mesh.geometry.getAttribute('position')
      expect(position.array, mesh.name).toBeInstanceOf(Float32Array)
      expect(position.normalized, mesh.name).toBe(false)
      expect(mesh.parent, mesh.name).toBe(root)
      expect(mesh.matrix.equals(new THREE.Matrix4()), mesh.name).toBe(true)
      const want = expected.get(mesh.name)!
      expect(position.array.length, mesh.name).toBe(want.length)
      const worst = want.reduce((max, value, index) => Math.max(max, Math.abs(value - position.array[index])), 0)
      expect(worst, mesh.name).toBeLessThan(1e-5)
    }
  })
})

// Muskuli i prekur ndizet butë (V142): ngjyra, drita nga brenda, kontura dhe aureola kalojnë nga
// gjendja e mëparshme te e reja; shikuesi thërret `blendPaint` me kohën e lehtësuar.
function fakeBody(names: string[]): BodyMeshes {
  const muscles = new Map<string, MuscleMesh>()
  for (const name of names) {
    const material = new THREE.MeshStandardMaterial()
    material.userData.rim = { value: new THREE.Color(0, 0, 0) }
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(), material) as MuscleMesh
    mesh.name = name
    muscles.set(name, mesh)
  }
  return { root: new THREE.Group(), muscles, skin: null, look: lookOf([0, 0, 0]), aura: { fade: { value: 1 }, scale: { value: 1 } } }
}

function paint(mesh: MuscleMesh, color: number, intensity: number) {
  mesh.material.color.setHex(color)
  mesh.material.emissive.setHex(color)
  mesh.material.emissiveIntensity = intensity
  ;(mesh.material.userData.rim as { value: THREE.Color }).value.setHex(color)
}

const auraOf = (mesh: MuscleMesh) => mesh.userData.aura as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> | undefined

describe('ngjyrosja e butë', () => {
  it('përzien ngjyrën, dritën, konturën dhe aureolën nga gjendja e vjetër te e reja', () => {
    const body = fakeBody(['biceps_brachii'])
    const mesh = body.muscles.get('biceps_brachii')!
    paint(mesh, 0x000000, 0)
    const from = readPaint(body)
    paint(mesh, 0xffffff, 1)
    const to = new Map(readPaint(body))
    to.set('biceps_brachii', { ...to.get('biceps_brachii')!, aura: 0.8 })

    blendPaint(body, from, to, 0.5)
    expect(mesh.material.color.r).toBeCloseTo(0.5)
    expect(mesh.material.emissive.g).toBeCloseTo(0.5)
    expect(mesh.material.emissiveIntensity).toBeCloseTo(0.5)
    expect((mesh.material.userData.rim as { value: THREE.Color }).value.b).toBeCloseTo(0.5)
    const aura = auraOf(mesh)!
    expect(aura.material.uniforms.uStrength.value).toBeCloseTo(0.4)
    expect((aura.material.uniforms.uColor.value as THREE.Color).r).toBeCloseTo(0.5)

    blendPaint(body, from, to, 1)
    expect(mesh.material.color.r).toBeCloseTo(1)
    expect(auraOf(mesh)?.material.uniforms.uStrength.value).toBeCloseTo(0.8)
  })

  it('aureola shuhet butë dhe hiqet vetëm në fund', () => {
    const body = fakeBody(['biceps_brachii'])
    const mesh = body.muscles.get('biceps_brachii')!
    paint(mesh, 0xffffff, 1)
    const lit = readPaint(body)
    const from = new Map([['biceps_brachii', { ...lit.get('biceps_brachii')!, aura: 0.8 }]])
    paint(mesh, 0x000000, 0)
    const to = readPaint(body)
    expect(to.get('biceps_brachii')!.aura).toBe(0)

    blendPaint(body, from, to, 0.75)
    expect(auraOf(mesh)?.material.uniforms.uStrength.value).toBeCloseTo(0.2)
    blendPaint(body, from, to, 1)
    expect(auraOf(mesh)).toBeUndefined()
    expect(mesh.children).toHaveLength(0)
  })

  it('njeh kur asgjë nuk ndryshoi, që shikuesi të mos nisë kalimin kot', () => {
    const body = fakeBody(['biceps_brachii', 'triceps_brachii'])
    paint(body.muscles.get('biceps_brachii')!, 0x336699, 0.4)
    const before = readPaint(body)
    expect(samePaint(before, readPaint(body))).toBe(true)
    paint(body.muscles.get('triceps_brachii')!, 0x336699, 0.4)
    expect(samePaint(before, readPaint(body))).toBe(false)
  })

  it('zgjat 250 ms dhe ngadalësohet në fund', () => {
    expect(PAINT_MS).toBe(250)
    expect(paintEase(0)).toBe(0)
    expect(paintEase(1)).toBe(1)
    expect(paintEase(0.5)).toBeGreaterThan(0.5)
  })
})

describe('paintTransition', () => {
  const setup = (still = false) => {
    const body = fakeBody(['biceps_brachii'])
    const mesh = body.muscles.get('biceps_brachii')!
    return { mesh, painter: paintTransition(body, still) }
  }
  // Ease-out kubik në gjysmë të kohës: 1 − 0,5³.
  const HALF = 0.875

  it('ngjyrosja e parë vendoset menjëherë', () => {
    const { mesh, painter } = setup()
    painter.paint(() => paint(mesh, 0xffffff, 1), 0)
    expect(mesh.material.color.r).toBe(1)
    expect(painter.step(10)).toBe(false)
  })

  it('pastaj kalon nga ngjyra e vjetër te e reja në 250 ms', () => {
    const { mesh, painter } = setup()
    painter.paint(() => paint(mesh, 0x000000, 0), 0)
    painter.paint(() => paint(mesh, 0xffffff, 1), 1000)
    expect(mesh.material.color.r).toBe(0)
    expect(painter.step(1000 + PAINT_MS / 2)).toBe(true)
    expect(mesh.material.color.r).toBeCloseTo(HALF)
    expect(painter.step(1000 + PAINT_MS)).toBe(false)
    expect(mesh.material.color.r).toBe(1)
    expect(painter.step(2000)).toBe(false)
  })

  it('një ngjyrosje e re në mes nis nga ku ishte, jo nga fillimi', () => {
    const { mesh, painter } = setup()
    painter.paint(() => paint(mesh, 0x000000, 0), 0)
    painter.paint(() => paint(mesh, 0xffffff, 1), 1000)
    painter.step(1000 + PAINT_MS / 2)
    painter.paint(() => paint(mesh, 0x000000, 0), 1000 + PAINT_MS / 2)
    expect(mesh.material.color.r).toBeCloseTo(HALF)
    painter.step(1000 + PAINT_MS)
    expect(mesh.material.color.r).toBeCloseTo(HALF * (1 - HALF))
    painter.step(1000 + PAINT_MS * 2)
    expect(mesh.material.color.r).toBe(0)
  })

  it('pa ndryshim ose me lëvizje të reduktuar nuk ka kalim', () => {
    const same = setup()
    same.painter.paint(() => paint(same.mesh, 0x336699, 0.4), 0)
    same.painter.paint(() => paint(same.mesh, 0x336699, 0.4), 1000)
    expect(same.painter.step(1100)).toBe(false)

    const still = setup(true)
    still.painter.paint(() => paint(still.mesh, 0x000000, 0), 0)
    still.painter.paint(() => paint(still.mesh, 0xffffff, 1), 1000)
    expect(still.mesh.material.color.r).toBe(1)
    expect(still.painter.step(1100)).toBe(false)
  })
})
