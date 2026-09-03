import type { Contact } from './types'

/** Au-delà, on garde la trace de l'extraction sans pouvoir la recharger. */
export const MAX_RELOADABLE_CONTACTS = 5000
export const MAX_HISTORY_ENTRIES = 20

export type HistoryEntry = {
  id: string
  /** Date ISO ; l'affichage est localisé au moment du rendu. */
  date: string
  count: number
  /** Origine lisible : « texte collé », « 3 fichiers », « liste.eml »… */
  label: string
  /** Faux quand l'extraction était trop volumineuse pour être conservée. */
  reloadable: boolean
  contacts: Contact[]
}

export type NewHistoryEntry = {
  id: string
  date: string
  label: string
  contacts: Contact[]
}

/**
 * Ajoute une entrée en tête et borne l'historique. Les listes très volumineuses
 * sont enregistrées sans leurs contacts : mieux vaut une entrée honnêtement
 * non rechargeable qu'un fichier de préférences de plusieurs dizaines de Mo.
 */
export function addHistoryEntry(
  history: HistoryEntry[],
  entry: NewHistoryEntry,
  max = MAX_HISTORY_ENTRIES
): HistoryEntry[] {
  const reloadable = entry.contacts.length <= MAX_RELOADABLE_CONTACTS
  const complete: HistoryEntry = {
    id: entry.id,
    date: entry.date,
    label: entry.label,
    count: entry.contacts.length,
    reloadable,
    contacts: reloadable ? entry.contacts.map(({ name, email }) => ({ name, email })) : []
  }
  return [complete, ...history.filter((item) => item.id !== entry.id)].slice(0, max)
}

export function removeHistoryEntry(history: HistoryEntry[], id: string): HistoryEntry[] {
  return history.filter((entry) => entry.id !== id)
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

/** Relit un historique depuis le disque en écartant les entrées abîmées. */
export function readHistory(raw: unknown): HistoryEntry[] {
  if (!Array.isArray(raw)) return []
  const entries: HistoryEntry[] = []
  for (const item of raw) {
    if (!isRecord(item)) continue
    if (typeof item.id !== 'string' || typeof item.date !== 'string') continue
    const contacts = Array.isArray(item.contacts)
      ? item.contacts.filter(
          (contact): contact is Contact =>
            isRecord(contact) &&
            typeof contact.name === 'string' &&
            typeof contact.email === 'string'
        )
      : []
    entries.push({
      id: item.id,
      date: item.date,
      label: typeof item.label === 'string' ? item.label : 'Extraction',
      count: typeof item.count === 'number' ? item.count : contacts.length,
      reloadable: item.reloadable === true && contacts.length > 0,
      contacts
    })
  }
  return entries.slice(0, MAX_HISTORY_ENTRIES)
}
