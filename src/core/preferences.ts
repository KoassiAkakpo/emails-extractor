import type { ExportColumn } from './types'

export type ThemeChoice = 'system' | 'light' | 'dark'

export type Preferences = {
  theme: ThemeChoice
  dedupe: boolean
  autoExtract: boolean
  csvSeparator: ',' | ';'
  exportColumns: ExportColumn[]
  restoreSession: boolean
}

const ALL_COLUMNS: ExportColumn[] = [
  'fullName',
  'firstName',
  'lastName',
  'email',
  'domain',
  'status'
]

export const DEFAULT_PREFERENCES: Preferences = {
  theme: 'system',
  dedupe: true,
  autoExtract: false,
  // Excel en français attend le point-virgule ; c'est le cas d'usage principal.
  csvSeparator: ';',
  exportColumns: ALL_COLUMNS,
  restoreSession: true
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

const boolOr = (value: unknown, fallback: boolean): boolean =>
  typeof value === 'boolean' ? value : fallback

const oneOf = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
  typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback

function readColumns(value: unknown): ExportColumn[] {
  if (!Array.isArray(value)) return DEFAULT_PREFERENCES.exportColumns
  const kept = value.filter((entry): entry is ExportColumn =>
    (ALL_COLUMNS as string[]).includes(entry as string)
  )
  // Une liste vide rendrait tout export illisible : on revient au défaut.
  return kept.length > 0 ? kept : DEFAULT_PREFERENCES.exportColumns
}

/**
 * Fusionne un contenu de stockage quelconque avec les valeurs par défaut.
 * Un enregistrement corrompu, tronqué ou écrit par une version future ne doit
 * jamais empêcher l'application de démarrer : chaque champ est validé isolément.
 */
export function mergePreferences(raw: unknown): Preferences {
  if (!isRecord(raw)) return { ...DEFAULT_PREFERENCES }
  return {
    theme: oneOf(raw.theme, ['system', 'light', 'dark'] as const, DEFAULT_PREFERENCES.theme),
    dedupe: boolOr(raw.dedupe, DEFAULT_PREFERENCES.dedupe),
    autoExtract: boolOr(raw.autoExtract, DEFAULT_PREFERENCES.autoExtract),
    csvSeparator: oneOf(raw.csvSeparator, [',', ';'] as const, DEFAULT_PREFERENCES.csvSeparator),
    exportColumns: readColumns(raw.exportColumns),
    restoreSession: boolOr(raw.restoreSession, DEFAULT_PREFERENCES.restoreSession)
  }
}
