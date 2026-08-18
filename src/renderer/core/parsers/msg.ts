import type { Contact } from '../../../shared/types'
import { extractContacts } from '../extract'

const MIN_RUN = 5

/**
 * Un .msg Outlook est un conteneur binaire (OLE/CFB) dont les propriétés sont
 * stockées en UTF-16LE ou en ASCII. Plutôt que d'embarquer un parseur CFB
 * complet, on relève les suites de caractères imprimables et on y cherche des
 * adresses.
 *
 * C'est une extraction « au mieux » : elle récupère les adresses de façon
 * fiable, mais l'appariement nom/adresse est perdu la plupart du temps, les
 * deux étant stockés dans des propriétés distinctes.
 */
export function extractStrings(bytes: Uint8Array): string[] {
  const runs: string[] = []
  const isPrintable = (byte: number): boolean => byte >= 0x20 && byte <= 0x7e

  let ascii = ''
  for (let i = 0; i < bytes.length; i++) {
    if (isPrintable(bytes[i])) ascii += String.fromCharCode(bytes[i])
    else {
      if (ascii.length >= MIN_RUN) runs.push(ascii)
      ascii = ''
    }
  }
  if (ascii.length >= MIN_RUN) runs.push(ascii)

  // UTF-16LE : un octet imprimable suivi d'un octet nul.
  for (const offset of [0, 1]) {
    let utf16 = ''
    for (let i = offset; i + 1 < bytes.length; i += 2) {
      if (isPrintable(bytes[i]) && bytes[i + 1] === 0) utf16 += String.fromCharCode(bytes[i])
      else {
        if (utf16.length >= MIN_RUN) runs.push(utf16)
        utf16 = ''
      }
    }
    if (utf16.length >= MIN_RUN) runs.push(utf16)
  }

  return runs
}

export function parseMsg(bytes: Uint8Array): Contact[] {
  const text = extractStrings(bytes)
    // Les adresses internes Exchange (/O=…/CN=…) ne sont pas des emails utiles.
    .filter((run) => !run.includes('/O=') && !run.includes('/CN='))
    .join('\n')
  return extractContacts(text)
}
