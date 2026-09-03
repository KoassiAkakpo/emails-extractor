/** Modèle métier partagé par les trois process (main, preload, renderer). */
export type Contact = {
  name: string
  email: string
  /** Nom du fichier d'origine, absent pour une saisie collée. */
  source?: string
}

export type DedupeResult = {
  contacts: Contact[]
  duplicatesRemoved: number
}

/** État de confiance d'une adresse, calculé hors ligne. */
export type ContactStatus = 'valid' | 'doubtful' | 'invalid'

export type IssueType =
  | 'syntax' // l'adresse ne respecte pas la forme attendue
  | 'tld-unknown' // extension absente de la liste embarquée
  | 'domain-typo' // faute de frappe probable sur un domaine courant
  | 'role' // adresse de fonction (info@, contact@…), pas une personne

export type Issue = {
  type: IssueType
  /** Correction proposée, uniquement pour `domain-typo`. */
  suggestion?: string
}

/** Contact enrichi manipulé par l'interface. `id` est stable pendant la session. */
export type AnnotatedContact = Contact & {
  id: number
  domain: string
  firstName: string
  lastName: string
  status: ContactStatus
  issues: Issue[]
}

/** Fichier remis au renderer : les octets bruts, décodés côté core. */
export type ImportedFile = {
  name: string
  bytes: Uint8Array
}

export type ExportFormat = 'csv' | 'xlsx' | 'vcf'

export type ExportColumn = 'fullName' | 'firstName' | 'lastName' | 'email' | 'domain' | 'status'

export type ExportRequest = {
  format: ExportFormat
  contacts: AnnotatedContact[]
  columns: ExportColumn[]
  /** CSV uniquement : séparateur de colonnes. */
  separator?: ',' | ';'
}

/**
 * Issue d'un enregistrement. Le navigateur ne révèle jamais le chemin choisi :
 * l'appelant sait seulement que le fichier est parti, ou pourquoi il n'est pas
 * parti. `canceled` distingue un abandon volontaire d'une vraie erreur.
 */
export type SaveResult =
  { ok: true } | { ok: false; canceled: true } | { ok: false; canceled: false; error: string }

export type ImportResult = {
  files: ImportedFile[]
  errors: string[]
}

/**
 * Commandes de l'application, atteignables depuis le menu de la page comme au
 * clavier. Une seule liste : le menu et les raccourcis ne peuvent pas diverger.
 */
export const COMMANDS = [
  'extract',
  'clear',
  'example',
  'open',
  'export-csv',
  'export-xlsx',
  'export-vcf',
  'copy-table',
  'copy-csv',
  'copy-emails',
  'focus-search',
  'export-last',
  'preferences',
  'history',
  'about',
  'install'
] as const

export type Command = (typeof COMMANDS)[number]
