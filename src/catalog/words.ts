// Fjalët e tekstit të lirë dhe të kërkimit: normalizimi dhe mbaresat e shqipes. Logjikë pa UI, e përbashkët për Kutinë
// (`nutrition/free-text.ts`), kërkimin (`search.ts`) dhe fjalët e përditshme (`everyday.ts`).

/** Tekst pa shenja dhe pa dallim shkronjash: "Vezë" → "veze", "Çedar" → "cedar"; pikësimi bëhet hapësirë. */
export function normalize(value: string): string {
  let text = value.toLowerCase()
  // NFD vetëm kur ka shkronja jashtë ASCII-t: shumica e emrave anglisht kalojnë pa të.
  // eslint-disable-next-line no-control-regex
  if (/[^\u0000-\u007f]/.test(text)) text = text.normalize('NFD').replace(/\p{M}/gu, '')
  return text.replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
}

/** Fjalët që nuk janë emri i ushqimit. */
export const FILLER = new Set(['e', 'i', 'te', 'se', 'ne', 'nga', 'rreth', 'nja', 'afro', 'pak', 'ca', 'disa', 'me', 'of', 'the', 'some', 'about', 'with', 'at', 'in', 'on', 'for'])

/** Emri ose teksti si fjalë, pa ato që nuk janë emri. */
export const words = (phrase: string) => normalize(phrase).split(' ').filter((word) => word && !FILLER.has(word))

const SUFFIXES = new Set(['', 'a', 'e', 'i', 'u', 't', 'n', 's', 'et', 'at', 'it', 'ut', 'en', 'in', 'un', 'es', 'ave', 'eve', 've', 'ra', 'rat', 'te', 'ish', 'esh', 'je', 'eje', 'oes'])

/** Gjinorja në njëjës dhe në shumës: "supë domatesh" dhe "supë domateje" janë e njëjta gjellë. */
const GENITIVE = /(?:eje|esh|eve)$/

/** Fjala e tekstit është e njëjta me atë të emrit, me mbaresat e shqipes ("vezët", "bukën", "mollës"). */
export function sameWord(said: string, name: string): boolean {
  if (said === name) return true
  // "Sanduiç" dhe "sandviç" shkruhen të dyja.
  if (said.startsWith('sanduic') || name.startsWith('sanduic')) {
    const [one, other] = [said, name].map((word) => word.replace(/^sanduic/, 'sandvic'))
    return sameWord(one, other)
  }
  if (said.length < 3 || name.length < 3) return false
  // Shumësi anglisht me një "s" pas fjalës së plotë ("banana" / "bananas").
  if (`${said}s` === name || `${name}s` === said) return true
  if (GENITIVE.test(said) && GENITIVE.test(name) && said.length > 6 && said.slice(0, -3) === name.slice(0, -3)) return true
  const stem = (word: string) => (/[aeiou]$/.test(word) ? word.slice(0, -1) : word)
  const root = stem(name)
  if (root.length >= 3 && said.startsWith(root) && SUFFIXES.has(said.slice(root.length))) return true
  const own = stem(said)
  // Shumësi anglisht dhe njëjësi i thënë kur emri është në shumës ("egg" / "eggs", "domate" / "domatet").
  return own.length >= 3 && name.startsWith(own) && SUFFIXES.has(name.slice(own.length))
}
