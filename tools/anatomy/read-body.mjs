import { readFileSync } from 'node:fs'
import { NodeIO } from '@gltf-transform/core'
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions'
import { MeshoptDecoder } from 'meshoptimizer'

// Leximi i GLB-së së trupit për provat e Node-it. Skedari është i ngjeshur me meshopt (V142): pozicionet
// ruhen si Int16 të normalizuara dhe zhvendosja e shkalla e çdo muskuli janë te nyja. Këtu kulmet
// kthehen në koordinatat e trupit si Float32, njësoj si i sheh app-i pas `parseBody`.

export const BODY_FILE = new URL('../../public/anatomy/body.glb', import.meta.url)

/** Dokumenti i gltf-transform me zgjerimet e ngjeshjes të njohura. */
export async function readBodyDocument(file = BODY_FILE) {
  await MeshoptDecoder.ready
  const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
  return io.readBinary(new Uint8Array(readFileSync(file)))
}

/** Kulmet e një nyjeje në koordinatat e trupit (pa kuantizimin dhe me matricën e nyjes). */
export function modelPositions(node) {
  const position = node.getMesh().listPrimitives()[0].getAttribute('POSITION')
  const m = node.getWorldMatrix()
  const out = new Float32Array(position.getCount() * 3)
  const v = [0, 0, 0]
  for (let index = 0; index < position.getCount(); index++) {
    position.getElement(index, v)
    out[index * 3] = m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12]
    out[index * 3 + 1] = m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13]
    out[index * 3 + 2] = m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14]
  }
  return out
}

/** Nyjet me rrjetë: emri, kulmet në koordinatat e trupit dhe indekset. */
export async function readBody(file = BODY_FILE) {
  const document = await readBodyDocument(file)
  return document
    .getRoot()
    .listNodes()
    .filter((node) => node.getMesh())
    .map((node) => ({ name: node.getName(), positions: modelPositions(node), indices: node.getMesh().listPrimitives()[0].getIndices().getArray() }))
}
