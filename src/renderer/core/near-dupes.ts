import type { AnnotatedContact } from '../../shared/types'
import { domainOf, localPartOf } from './validate'

/** Fournisseurs pour lesquels les points de la partie locale sont ignorés. */
const DOT_INSENSITIVE = new Set(['gmail.com', 'googlemail.com'])

/**
 * Clé d'identité « souple » : alias +tag retiré, points ignorés chez Gmail.
 * `nom+asso@gmail.com`, `n.o.m@gmail.com` et `nom@gmail.com` partagent la même clé.
 */
export function aliasKey(email: string): string {
  const domain = domainOf(email)
  let local = localPartOf(email).toLowerCase().split('+')[0]
  if (DOT_INSENSITIVE.has(domain)) local = local.replace(/\./g, '')
  return `${local}@${domain === 'googlemail.com' ? 'gmail.com' : domain}`
}

export type NearDuplicateGroup = {
  reason: 'alias' | 'same-local' | 'same-name'
  key: string
  ids: number[]
}

const nameKey = (contact: AnnotatedContact): string =>
  contact.name
    .toLocaleLowerCase('fr')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z ]/g, '')
    .split(' ')
    .filter(Boolean)
    .sort()
    .join(' ')

/**
 * Regroupe les contacts qui se ressemblent sans être identiques. Ne supprime
 * rien : l'arbitrage revient à l'utilisateur (§3.3 de FEATURE.md).
 */
export function findNearDuplicates(contacts: AnnotatedContact[]): NearDuplicateGroup[] {
  const groups: NearDuplicateGroup[] = []
  const collect = (
    reason: NearDuplicateGroup['reason'],
    keyOf: (contact: AnnotatedContact) => string
  ) => {
    const buckets = new Map<string, number[]>()
    for (const contact of contacts) {
      const key = keyOf(contact)
      if (!key) continue
      const bucket = buckets.get(key)
      if (bucket) bucket.push(contact.id)
      else buckets.set(key, [contact.id])
    }
    for (const [key, ids] of buckets) {
      if (ids.length > 1) groups.push({ reason, key, ids })
    }
  }

  collect('alias', (contact) => aliasKey(contact.email))
  collect('same-local', (contact) => localPartOf(contact.email).toLowerCase())
  collect('same-name', nameKey)

  // Un groupe « alias » couvre déjà ses membres : inutile de les resignaler
  // sous un motif plus faible.
  const covered = new Set<string>()
  const result: NearDuplicateGroup[] = []
  for (const group of groups) {
    const signature = [...group.ids].sort((a, b) => a - b).join(',')
    if (covered.has(signature)) continue
    covered.add(signature)
    result.push(group)
  }
  return result
}
