import type { Contact } from '../../../shared/types'
import { extractContacts } from '../extract'
import { decodeEncodedWords, decodeQuotedPrintable } from './mime'

/** Seuls ces en-têtes contiennent des adresses de personnes. */
const ADDRESS_HEADERS = new Set(['from', 'to', 'cc', 'bcc', 'reply-to', 'sender'])

/**
 * Déplie les en-têtes repliés sur plusieurs lignes (RFC 5322 : une ligne
 * commençant par une espace prolonge la précédente).
 */
function unfold(headerBlock: string): string[] {
  const lines: string[] = []
  for (const raw of headerBlock.split(/\r?\n/)) {
    if (/^[ \t]/.test(raw) && lines.length > 0) lines[lines.length - 1] += ' ' + raw.trim()
    else lines.push(raw)
  }
  return lines
}

/**
 * Extrait les contacts d'un fichier .eml : en-têtes d'adresses d'abord, puis le
 * corps. `Message-ID`, `Received` et consorts sont volontairement ignorés — ils
 * contiennent des motifs `identifiant@serveur` qui ne sont pas des contacts.
 */
export function parseEml(text: string): Contact[] {
  const separator = text.search(/\r?\n\r?\n/)
  const headerBlock = separator === -1 ? text : text.slice(0, separator)
  const body = separator === -1 ? '' : text.slice(separator)

  const found: Contact[] = []
  for (const line of unfold(headerBlock)) {
    const colon = line.indexOf(':')
    if (colon === -1) continue
    const name = line.slice(0, colon).trim().toLowerCase()
    if (!ADDRESS_HEADERS.has(name)) continue
    found.push(...extractContacts(decodeEncodedWords(line.slice(colon + 1))))
  }

  const isQuotedPrintable = /content-transfer-encoding:\s*quoted-printable/i.test(headerBlock)
  const decodedBody = isQuotedPrintable ? decodeQuotedPrintable(body) : body
  found.push(...extractContacts(decodedBody))

  return found
}
