import type { Contact } from './types'

/** Travail en cours : texte source et contacts extraits. */
export type Session = {
  text: string
  contacts: Contact[]
}

/**
 * Bornes de sauvegarde de session. Au-delà on tronque : le quota d'un navigateur
 * est partagé avec le reste du site et peut être révoqué sans prévenir, mieux
 * vaut une session tronquée qu'une écriture refusée.
 */
export const MAX_SESSION_TEXT = 4 * 1024 * 1024
export const MAX_SESSION_CONTACTS = 20000

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

/** Ramène une session dans ses bornes et ne conserve que nom et adresse. */
export function boundSession(session: Session | null): Session | null {
  if (!session) return null
  return {
    text: session.text.slice(0, MAX_SESSION_TEXT),
    contacts: session.contacts
      .slice(0, MAX_SESSION_CONTACTS)
      .map(({ name, email }) => ({ name, email }))
  }
}

/**
 * Relit une session depuis le stockage en écartant tout ce qui est abîmé.
 * Une session vide vaut « pas de session » : rien à restaurer.
 */
export function readSession(raw: unknown): Session | null {
  if (!isRecord(raw)) return null
  const text = typeof raw.text === 'string' ? raw.text : ''
  const contacts = Array.isArray(raw.contacts)
    ? raw.contacts.filter(
        (contact): contact is Contact =>
          isRecord(contact) && typeof contact.name === 'string' && typeof contact.email === 'string'
      )
    : []
  if (!text && contacts.length === 0) return null
  return boundSession({ text, contacts })
}
