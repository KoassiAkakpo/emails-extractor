/** Préfixes d'en-tête d'email à retirer d'un nom (FR + EN). */
const LABEL_PREFIX = /^\s*(from|to|cc|bcc|de|à|a|copie|cci)\s*:\s*/i

/**
 * Nettoie le libellé qui précède une adresse dans un motif « Nom <email> ».
 * Renvoie une chaîne vide si rien d'exploitable ne subsiste, ou si le nom
 * n'est qu'une répétition de l'adresse.
 */
export function cleanName(raw: string, email: string): string {
  let name = raw || ''
  name = name.replace(LABEL_PREFIX, '')
  // Les listes institutionnelles collent souvent l'organisation au nom : [ECOWAS], (service).
  name = name.replace(/\[[^\]]*\]/g, ' ')
  name = name.replace(/\([^)]*\)/g, ' ')
  name = name.replace(/["'[\]()]/g, ' ')
  name = name.replace(/^[\s,;:>-]+|[\s,;:<-]+$/g, '')
  name = name.replace(/\s+/g, ' ').trim()
  if (!name || name.toLowerCase() === email.toLowerCase()) return ''
  return name
}
