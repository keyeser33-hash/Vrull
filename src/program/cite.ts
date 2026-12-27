// Burimet e udhëzuesve ruhen si një varg i vetëm, me fjalët lidhëse shqip (`guides/*.json`: `who` dhe
// `sources.*.label`). Në anglisht ato fjalë përkthehen këtu (V225g); emrat e njerëzve, revistave dhe
// teksti shqip nuk ndryshojnë. `cite.test.ts` e nis mbi të gjithë udhëzuesit.

const WORDS: readonly [RegExp, string][] = [
  [/studimi i Porcari dhe kolegëve/g, 'study by Porcari et al.'],
  [/studimi i Universitetit të Wisconsin–La Crosse/g, 'University of Wisconsin–La Crosse study'],
  [/studimi për ushtrimet e bicepsit/g, 'biceps exercise study'],
  [/Universiteti i Wisconsin–La Crosse/g, 'University of Wisconsin–La Crosse'],
  [/Universiteti i Waterloo/g, 'University of Waterloo'],
  [/profesor emeritus/g, 'professor emeritus'],
  [/përmes /g, 'via '],
  [/ dhe kolegët/g, ' et al.'],
  [/autori i /g, 'author of '],
  // "lexuar nga orkestruesi" është shënim i brendshëm: anglishtja mban vetëm llojin e burimit.
  [/përshkrimi i videos, lexuar nga orkestruesi|përshkrimi i videos|video, përshkrimi/g, 'video description'],
  [/\(stërvitje gjoksi në shtëpi\)/g, '(at-home chest workout)'],
  [/\(kabllo\)/g, '(cable)'],
  [/\(me shufër\)/g, '(barbell)'],
  [/\(makinë\)/g, '(machine)'],
  [/\(kanali ([^)]+)\)/g, '($1 channel)'],
  [/ nr\. /g, ' no. '],
  [/ dhe /g, ' and '],
]

/** Emri i burimit ose i ekspertit në gjuhën e app-it. */
export function cite(text: string, lang: 'sq' | 'en'): string {
  return lang === 'sq' ? text : WORDS.reduce((out, [from, to]) => out.replace(from, to), text)
}
