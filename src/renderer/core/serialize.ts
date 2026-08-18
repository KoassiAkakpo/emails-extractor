import type { AnnotatedContact, Contact, ExportColumn, ExportFormat } from '../../shared/types'
import { localPartOf } from './validate'

export const COLUMN_LABELS: Record<ExportColumn, string> = {
  fullName: 'Nom complet',
  firstName: 'Prénom',
  lastName: 'Nom',
  email: 'Email',
  domain: 'Domaine',
  status: 'Valide'
}

export const DEFAULT_COLUMNS: ExportColumn[] = [
  'fullName',
  'firstName',
  'lastName',
  'email',
  'domain',
  'status'
]

export const STATUS_LABELS = {
  valid: 'Valide',
  doubtful: 'À vérifier',
  invalid: 'Invalide'
} as const

const hasAnnotations = (contact: Contact | AnnotatedContact): contact is AnnotatedContact =>
  'status' in contact

/** Valeur d'une colonne pour un contact, annoté ou non. */
export function cellValue(contact: Contact | AnnotatedContact, column: ExportColumn): string {
  switch (column) {
    case 'fullName':
      return contact.name
    case 'email':
      return contact.email
    case 'firstName':
      return hasAnnotations(contact) ? contact.firstName : ''
    case 'lastName':
      return hasAnnotations(contact) ? contact.lastName : ''
    case 'domain':
      return hasAnnotations(contact) ? contact.domain : ''
    case 'status':
      return hasAnnotations(contact) ? STATUS_LABELS[contact.status] : ''
  }
}

export function toRows(
  contacts: Array<Contact | AnnotatedContact>,
  columns: ExportColumn[]
): { header: string[]; rows: string[][] } {
  return {
    header: columns.map((column) => COLUMN_LABELS[column]),
    rows: contacts.map((contact) => columns.map((column) => cellValue(contact, column)))
  }
}

/** TSV : format qui se colle directement dans Excel ou Google Sheets. */
export function toTsv(
  contacts: Array<Contact | AnnotatedContact>,
  columns: ExportColumn[] = ['fullName', 'email']
): string {
  const { header, rows } = toRows(contacts, columns)
  // Une tabulation dans une cellule casserait l'alignement du collage.
  const clean = (value: string) => value.replace(/[\t\r\n]+/g, ' ')
  return [header.join('\t'), ...rows.map((row) => row.map(clean).join('\t'))].join('\n')
}

const csvField = (value: string, separator: string): string => {
  const needsQuotes = value.includes(separator) || /["\r\n]/.test(value)
  const escaped = value.replace(/"/g, '""')
  return needsQuotes ? `"${escaped}"` : escaped
}

export type CsvOptions = {
  columns?: ExportColumn[]
  separator?: ',' | ';'
  /** Fin de ligne ; l'écriture sur disque impose CRLF sur Windows. */
  eol?: string
  /** Force les guillemets sur tous les champs (compatibilité maximale). */
  quoteAll?: boolean
}

/**
 * CSV RFC 4180. Le BOM UTF-8 n'est PAS ajouté ici : il relève de l'écriture du
 * fichier (§1.1 de FEATURE.md), pas de la sérialisation.
 */
export function toCsv(
  contacts: Array<Contact | AnnotatedContact>,
  options: CsvOptions = {}
): string {
  const { columns = ['fullName', 'email'], separator = ',', eol = '\n', quoteAll = true } = options
  const { header, rows } = toRows(contacts, columns)
  const field = (value: string) =>
    quoteAll ? `"${value.replace(/"/g, '""')}"` : csvField(value, separator)
  return [
    header.map(field).join(separator),
    ...rows.map((row) => row.map(field).join(separator))
  ].join(eol)
}

const escapeVcard = (value: string): string =>
  value.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')

/**
 * vCard 3.0, une fiche par contact. Sans nom, `FN` reprend la partie locale de
 * l'adresse : une fiche sans `FN` est refusée par Contacts et par Outlook.
 * Les sauts de ligne sont en CRLF, comme l'exige la spécification.
 */
export function toVcf(contacts: Array<Contact | AnnotatedContact>): string {
  const cards = contacts.map((contact) => {
    const full = contact.name.trim() || localPartOf(contact.email)
    const first = hasAnnotations(contact) ? contact.firstName : ''
    const last = hasAnnotations(contact) ? contact.lastName : ''
    const structured = `${escapeVcard(last || full)};${escapeVcard(first)};;;`
    return [
      'BEGIN:VCARD',
      'VERSION:3.0',
      `FN:${escapeVcard(full)}`,
      `N:${structured}`,
      `EMAIL;TYPE=INTERNET,PREF:${escapeVcard(contact.email)}`,
      'END:VCARD'
    ].join('\r\n')
  })
  return cards.length > 0 ? cards.join('\r\n') + '\r\n' : ''
}

/** Liste d'adresses seules, à recoller dans un champ « À : ». */
export function toEmailList(
  contacts: Array<Contact | AnnotatedContact>,
  separator: ', ' | '; ' = ', '
): string {
  return contacts.map((contact) => contact.email).join(separator)
}

export const EXTENSION_BY_FORMAT: Record<ExportFormat, string> = {
  csv: 'csv',
  xlsx: 'xlsx',
  vcf: 'vcf'
}
