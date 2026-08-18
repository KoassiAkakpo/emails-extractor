import type { Contact } from '../../../shared/types'
import { extractContacts } from '../extract'

const DELIMITERS = [',', ';', '\t', '|'] as const

/** Choisit le séparateur le plus présent sur la première ligne non vide. */
export function detectDelimiter(text: string): string {
  const line = text.split(/\r?\n/).find((candidate) => candidate.trim().length > 0) ?? ''
  let best = ','
  let bestCount = 0
  for (const delimiter of DELIMITERS) {
    const count = line.split(delimiter).length - 1
    if (count > bestCount) {
      best = delimiter
      bestCount = count
    }
  }
  return best
}

/** Découpe un CSV en lignes de champs, en respectant les guillemets RFC 4180. */
export function parseDelimited(text: string, delimiter: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false

  for (let i = 0; i < text.length; i++) {
    const char = text[i]
    if (quoted) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"'
          i++
        } else quoted = false
      } else field += char
      continue
    }
    if (char === '"') quoted = true
    else if (char === delimiter) {
      row.push(field)
      field = ''
    } else if (char === '\n') {
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else if (char !== '\r') field += char
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field)
    rows.push(row)
  }
  return rows
}

const EMAIL_CELL = /^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/

const headerIndex = (header: string[], patterns: RegExp[]): number =>
  header.findIndex((cell) => patterns.some((pattern) => pattern.test(cell.trim())))

/**
 * Extrait les contacts d'un CSV/TSV. Si une ligne d'en-tête nomme les colonnes,
 * on s'y fie ; sinon on retient par ligne la première cellule qui est une
 * adresse et la première cellule voisine qui n'en est pas une.
 */
export function parseCsv(text: string): Contact[] {
  const delimiter = detectDelimiter(text)
  const rows = parseDelimited(text, delimiter).filter((row) => row.some((cell) => cell.trim()))
  if (rows.length === 0) return []

  const header = rows[0]
  const hasHeader =
    header.some((cell) => /mail|courriel/i.test(cell)) &&
    !header.some((cell) => EMAIL_CELL.test(cell.trim()))

  if (hasHeader) {
    const emailAt = headerIndex(header, [/mail/i, /courriel/i])
    const firstAt = headerIndex(header, [/pr[ée]nom/i, /first/i])
    // « Nom » seul est ambigu : à côté d'une colonne « Prénom » il désigne le nom
    // de famille, sinon le nom complet.
    const plainNameAt = headerIndex(header, [/^nom$/i, /^name$/i])
    const fullAt =
      headerIndex(header, [/^nom complet$/i, /^full ?name$/i]) !== -1
        ? headerIndex(header, [/^nom complet$/i, /^full ?name$/i])
        : firstAt === -1
          ? plainNameAt
          : -1
    const lastAt =
      headerIndex(header, [/^nom de famille$/i, /last/i, /surname/i]) !== -1
        ? headerIndex(header, [/^nom de famille$/i, /last/i, /surname/i])
        : firstAt !== -1
          ? plainNameAt
          : -1

    const contacts: Contact[] = []
    for (const row of rows.slice(1)) {
      const email = (row[emailAt] ?? '').trim()
      if (!email) continue
      const composed =
        fullAt !== -1 && (row[fullAt] ?? '').trim()
          ? (row[fullAt] ?? '').trim()
          : [row[firstAt] ?? '', row[lastAt] ?? ''].join(' ').trim()
      contacts.push({ name: composed, email })
    }
    if (contacts.length > 0) return contacts
  }

  const contacts: Contact[] = []
  for (const row of rows) {
    const cells = row.map((cell) => cell.trim())
    const emailAt = cells.findIndex((cell) => EMAIL_CELL.test(cell))
    if (emailAt === -1) {
      // Ligne sans cellule-adresse : on tente quand même le texte brut
      // (cas « Nom <email> » stocké dans une seule colonne).
      contacts.push(...extractContacts(cells.join(' ')))
      continue
    }
    const name = cells.find((cell, index) => index !== emailAt && cell && !cell.includes('@'))
    contacts.push({ name: name ?? '', email: cells[emailAt] })
  }
  return contacts
}
