// CSV (RFC 4180), pa varësi: lexim me ndarësin e gjetur nga kreu (Strong përdor `,` ose `;`), me thonjëza që mbajnë
// ndarës dhe rreshta të rinj, dhe fundet e rreshtave të Windows-it; shkrim me thonjëza vetëm ku duhen.

const DELIMITERS = [',', ';', '\t'] as const

/** Ndarësi që del më shumë te rreshti i parë, jashtë thonjëzave. */
function delimiterOf(text: string): string {
  const counts = new Map<string, number>(DELIMITERS.map((delimiter) => [delimiter, 0]))
  let quoted = false
  for (const char of text) {
    if (char === '"') quoted = !quoted
    else if (!quoted && (char === '\n' || char === '\r')) break
    else if (!quoted && counts.has(char)) counts.set(char, counts.get(char)! + 1)
  }
  return [...counts].sort((a, b) => b[1] - a[1])[0][0]
}

/** Rreshtat me fushat e tyre; rreshtat bosh kapërcehen. */
export function parseCsv(input: string): string[][] {
  const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input
  const delimiter = delimiterOf(text)
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  const endRow = () => {
    row.push(field)
    if (row.length > 1 || row[0] !== '') rows.push(row)
    row = []
    field = ''
  }
  for (let index = 0; index < text.length; index++) {
    const char = text[index]
    if (quoted) {
      if (char !== '"') field += char
      else if (text[index + 1] === '"') {
        field += '"'
        index++
      } else quoted = false
    } else if (char === '"' && field === '') quoted = true
    else if (char === delimiter) {
      row.push(field)
      field = ''
    } else if (char === '\n') endRow()
    else if (char === '\r') {
      if (text[index + 1] !== '\n') endRow()
    } else field += char
  }
  if (field !== '' || row.length > 0) endRow()
  return rows
}

export type Cell = string | number | null | undefined

const quote = (cell: Cell) => {
  if (cell === null || cell === undefined) return ''
  const text = String(cell)
  return /[",;\r\n]/.test(text) || text !== text.trim() ? `"${text.replaceAll('"', '""')}"` : text
}

/** Me CRLF dhe BOM, që Excel-i t'i lexojë shkronjat ë dhe ç. */
export function writeCsv(header: readonly string[], rows: readonly (readonly Cell[])[]): string {
  return `\uFEFF${[header, ...rows].map((row) => row.map(quote).join(',')).join('\r\n')}\r\n`
}
