import type { Contact } from '../../../shared/types'
import { cleanName } from '../clean'
import { extractContacts } from '../extract'

/**
 * Entités nommées HTML 4 de la plage Latin-1, dans l'ordre des points de code
 * 160 à 255. Une table complète évite les trous d'une liste choisie à la main
 * (`&euml;` manquait), et la casse compte : `&Auml;` n'est pas `&auml;`.
 */
const LATIN1_ENTITY_NAMES = [
  'nbsp',
  'iexcl',
  'cent',
  'pound',
  'curren',
  'yen',
  'brvbar',
  'sect',
  'uml',
  'copy',
  'ordf',
  'laquo',
  'not',
  'shy',
  'reg',
  'macr',
  'deg',
  'plusmn',
  'sup2',
  'sup3',
  'acute',
  'micro',
  'para',
  'middot',
  'cedil',
  'sup1',
  'ordm',
  'raquo',
  'frac14',
  'frac12',
  'frac34',
  'iquest',
  'Agrave',
  'Aacute',
  'Acirc',
  'Atilde',
  'Auml',
  'Aring',
  'AElig',
  'Ccedil',
  'Egrave',
  'Eacute',
  'Ecirc',
  'Euml',
  'Igrave',
  'Iacute',
  'Icirc',
  'Iuml',
  'ETH',
  'Ntilde',
  'Ograve',
  'Oacute',
  'Ocirc',
  'Otilde',
  'Ouml',
  'times',
  'Oslash',
  'Ugrave',
  'Uacute',
  'Ucirc',
  'Uuml',
  'Yacute',
  'THORN',
  'szlig',
  'agrave',
  'aacute',
  'acirc',
  'atilde',
  'auml',
  'aring',
  'aelig',
  'ccedil',
  'egrave',
  'eacute',
  'ecirc',
  'euml',
  'igrave',
  'iacute',
  'icirc',
  'iuml',
  'eth',
  'ntilde',
  'ograve',
  'oacute',
  'ocirc',
  'otilde',
  'ouml',
  'divide',
  'oslash',
  'ugrave',
  'uacute',
  'ucirc',
  'uuml',
  'yacute',
  'thorn',
  'yuml'
]

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  hellip: '…',
  ndash: '–',
  mdash: '—',
  lsquo: '\u2018',
  rsquo: '\u2019',
  ldquo: '\u201c',
  rdquo: '\u201d'
}

LATIN1_ENTITY_NAMES.forEach((name, index) => {
  ENTITIES[name] = String.fromCharCode(160 + index)
})

function decodeEntities(value: string): string {
  return value
    .replace(/&#(\d+);/g, (_whole, code: string) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_whole, code: string) =>
      String.fromCharCode(parseInt(code, 16))
    )
    .replace(
      /&([a-zA-Z]+);/g,
      (whole, name: string) => ENTITIES[name] ?? ENTITIES[name.toLowerCase()] ?? whole
    )
}

/**
 * Extrait les contacts d'un HTML (page enregistrée, message copié depuis
 * Outlook ou Gmail). Les liens `mailto:` donnent le meilleur appariement
 * nom/adresse : le texte du lien est le nom affiché.
 */
export function parseHtml(html: string): Contact[] {
  const withoutCode = html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')

  const found: Contact[] = []
  const mailto = /<a\b[^>]*href\s*=\s*["']mailto:([^"'?]+)[^"']*["'][^>]*>([\s\S]*?)<\/a>/gi
  let match: RegExpExecArray | null
  while ((match = mailto.exec(withoutCode)) !== null) {
    const email = decodeEntities(match[1]).trim()
    const label = decodeEntities(match[2].replace(/<[^>]+>/g, ' '))
    found.push({ name: cleanName(label, email), email })
  }

  const text = decodeEntities(withoutCode.replace(/<[^>]+>/g, ' '))
  found.push(...extractContacts(text))
  return found
}
