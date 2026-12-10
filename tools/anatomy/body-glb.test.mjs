// @vitest-environment node
import { readFileSync, statSync } from 'node:fs'
import { MUSCLE_GROUPS } from '@/program/muscles'
import { BODY_FILE, readBody, readBodyDocument } from './read-body.mjs'

// GLB-ja e Trupit (public/anatomy/body.glb, nga build.mjs): një nyje për çdo çelës të grupeve të
// muskujve plus lëkura, pozicione të vlefshme, e ngjeshur me meshopt (V142) dhe brenda 1 MB.

describe('modeli 3D i trupit', () => {
  it('ka saktë çelësat e muskujve dhe lëkurën, me pozicione të vlefshme dhe kufirin e trekëndëshave', async () => {
    const nodes = await readBody()
    const keys = MUSCLE_GROUPS.flatMap((group) => group.keys)
    expect(nodes.map((node) => node.name).sort()).toEqual([...keys, 'skin'].sort())
    for (const { name, positions, indices } of nodes) {
      expect(positions.length > 0 && positions.every(Number.isFinite), name).toBe(true)
      if (name !== 'skin') expect(indices.length / 3, name).toBeLessThanOrEqual(5000)
    }
  })

  it('pas zbërthimit trupi ka lartësinë e njeriut, me këmbët në dysheme', async () => {
    const skin = (await readBody()).find((node) => node.name === 'skin')
    const heights = skin.positions.filter((_, index) => index % 3 === 1)
    expect(Math.min(...heights)).toBeCloseTo(0, 2)
    expect(Math.max(...heights)).toBeGreaterThan(1.6)
    expect(Math.max(...heights)).toBeLessThan(1.9)
  })

  it('është e ngjeshur me meshopt, nën 1 MB, dhe ka licencën pranë', async () => {
    const used = (await readBodyDocument()).getRoot().listExtensionsUsed().map((extension) => extension.extensionName)
    expect(used).toEqual(expect.arrayContaining(['EXT_meshopt_compression', 'KHR_mesh_quantization']))
    expect(statSync(BODY_FILE).size).toBeLessThanOrEqual(1024 * 1024)
    expect(readFileSync(new URL('../../public/anatomy/LICENSE.txt', import.meta.url), 'utf8')).toContain('CC BY-SA 2.1')
  })
})
