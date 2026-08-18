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
 * Demande d'enregistrement envoyée par le renderer. Le contenu est déjà
 * sérialisé ; le process principal décide seul des filtres du dialogue, du BOM
 * et des fins de ligne — le renderer ne dicte pas la configuration système.
 */
export type SaveRequest = {
  format: ExportFormat
  defaultName: string
  text?: string
  bytes?: Uint8Array
}

export type SaveResult =
  | { ok: true; path: string }
  | { ok: false; canceled: true }
  | { ok: false; canceled: false; error: string }

export type ImportResult = {
  files: ImportedFile[]
  errors: string[]
}

/** Actions déclenchées depuis les menus natifs et relayées au renderer. */
export const MENU_ACTIONS = [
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
  'history'
] as const

export type MenuAction = (typeof MENU_ACTIONS)[number]
