import type { Contact } from '../../shared/types'
import { cleanName } from './clean'

// Motif « Nom <adresse@domaine> ». Le nom s'arrête à la virgule pour ne pas
// absorber le contact précédent dans une liste « A <a@x>, B <b@y> ».
const EMAIL_PAIR_SOURCE = '([^,<>]*)<\\s*([^<>@\\s]+@[^<>\\s]+)\\s*>'

// Adresse nue : exige un TLD alphabétique de 2 caractères minimum, ce qui écarte
// les faux positifs du type « version 1.2@3.4 ».
const BARE_EMAIL_SOURCE = '[A-Z0-9._%+-]+@[A-Z0-9.-]+\\.[A-Z]{2,}'

/**
 * Extrait les couples nom/email d'un texte libre.
 *
 * Deux passes : les paires « Nom <email> » d'abord, puis les adresses nues sur
 * le texte restant — les zones déjà consommées sont neutralisées pour qu'une
 * adresse ne soit jamais comptée deux fois.
 */
export function extractContacts(text: string): Contact[] {
  const found: Contact[] = []
  const claimed: Array<[number, number]> = []

  const pairRe = new RegExp(EMAIL_PAIR_SOURCE, 'g')
  let match: RegExpExecArray | null
  while ((match = pairRe.exec(text)) !== null) {
    const email = match[2].replace(/[.,;:]+$/, '')
    const name = cleanName(match[1], email)
    found.push({ name, email })
    claimed.push([match.index, match.index + match[0].length])
  }

  let remaining = text
  claimed.sort((a, b) => b[0] - a[0])
  for (const [start, end] of claimed) {
    remaining = remaining.slice(0, start) + ' ' + remaining.slice(end)
  }

  const bareRe = new RegExp(BARE_EMAIL_SOURCE, 'gi')
  let bare: RegExpExecArray | null
  while ((bare = bareRe.exec(remaining)) !== null) {
    found.push({ name: '', email: bare[0] })
  }

  return found
}
