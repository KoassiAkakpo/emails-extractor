import type { Contact, DedupeResult } from '../../shared/types'

/**
 * Dédoublonne sur l'email (casse ignorée) en conservant l'ordre d'apparition.
 * Si une occurrence ultérieure porte un nom que la première n'avait pas, le nom
 * est récupéré : dans un en-tête d'email, la même adresse apparaît souvent une
 * fois nue et une fois nommée.
 */
export function dedupeContacts(list: Contact[]): DedupeResult {
  const seen = new Map<string, Contact>()
  let duplicatesRemoved = 0

  for (const contact of list) {
    const key = contact.email.toLowerCase()
    const existing = seen.get(key)
    if (existing) {
      duplicatesRemoved++
      if (!existing.name && contact.name) existing.name = contact.name
    } else {
      seen.set(key, { ...contact })
    }
  }

  return { contacts: Array.from(seen.values()), duplicatesRemoved }
}
