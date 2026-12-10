// Tipet e `read-body.mjs` për provën te `src/components/body` (kulmet e app-it kundrejt gltf-transform).
export const BODY_FILE: URL
export interface BodyNode {
  name: string
  positions: Float32Array
  indices: Uint16Array | Uint32Array
}
export function readBody(file?: URL): Promise<BodyNode[]>
