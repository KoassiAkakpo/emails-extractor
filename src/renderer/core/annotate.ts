import type { AnnotatedContact, Contact } from '../../shared/types'
import { splitName } from './names'
import { domainOf, inspectEmail } from './validate'

let nextId = 1

/** Enrichit un contact : domaine, prénom/nom, état de validation, identifiant. */
export function annotate(contact: Contact): AnnotatedContact {
  const { status, issues } = inspectEmail(contact.email)
  const { firstName, lastName } = splitName(contact.name)
  return {
    ...contact,
    id: nextId++,
    domain: domainOf(contact.email),
    firstName,
    lastName,
    status,
    issues
  }
}

export function annotateAll(contacts: Contact[]): AnnotatedContact[] {
  return contacts.map(annotate)
}

/** Recalcule les champs dérivés après une édition, en conservant l'identifiant. */
export function reannotate(contact: AnnotatedContact): AnnotatedContact {
  const { status, issues } = inspectEmail(contact.email)
  const { firstName, lastName } = splitName(contact.name)
  return { ...contact, domain: domainOf(contact.email), firstName, lastName, status, issues }
}

/** Réservé aux tests : rend les identifiants reproductibles. */
export function resetIds(): void {
  nextId = 1
}
