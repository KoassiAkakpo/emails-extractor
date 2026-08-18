import type { ExportColumn } from './types'

export type ThemeChoice = 'system' | 'light' | 'dark'

export type WindowBounds = {
  width: number
  height: number
  x: number | null
  y: number | null
  maximized: boolean
}

export type Preferences = {
  theme: ThemeChoice
  dedupe: boolean
  autoExtract: boolean
  csvSeparator: ',' | ';'
  exportColumns: ExportColumn[]
  restoreSession: boolean
  lastExportDirectory: string | null
  window: WindowBounds | null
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
  restoreSession: true,
  lastExportDirectory: null,
  window: null
}

export const MIN_WINDOW = { width: 780, height: 560 }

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

function readWindow(value: unknown): WindowBounds | null {
  if (!isRecord(value)) return null
  const width = Number(value.width)
  const height = Number(value.height)
  if (!Number.isFinite(width) || !Number.isFinite(height)) return null
  const x = Number(value.x)
  const y = Number(value.y)
  return {
    width: Math.max(MIN_WINDOW.width, Math.round(width)),
    height: Math.max(MIN_WINDOW.height, Math.round(height)),
    x: Number.isFinite(x) ? Math.round(x) : null,
    y: Number.isFinite(y) ? Math.round(y) : null,
    maximized: boolOr(value.maximized, false)
  }
}

/**
 * Fusionne un contenu de fichier quelconque avec les valeurs par défaut.
 * Un fichier corrompu, tronqué ou écrit par une version future ne doit jamais
 * empêcher l'application de démarrer : chaque champ est validé isolément.
 */
export function mergePreferences(raw: unknown): Preferences {
  if (!isRecord(raw)) return { ...DEFAULT_PREFERENCES }
  return {
    theme: oneOf(raw.theme, ['system', 'light', 'dark'] as const, DEFAULT_PREFERENCES.theme),
    dedupe: boolOr(raw.dedupe, DEFAULT_PREFERENCES.dedupe),
    autoExtract: boolOr(raw.autoExtract, DEFAULT_PREFERENCES.autoExtract),
    csvSeparator: oneOf(raw.csvSeparator, [',', ';'] as const, DEFAULT_PREFERENCES.csvSeparator),
    exportColumns: readColumns(raw.exportColumns),
    restoreSession: boolOr(raw.restoreSession, DEFAULT_PREFERENCES.restoreSession),
    lastExportDirectory:
      typeof raw.lastExportDirectory === 'string' && raw.lastExportDirectory.length > 0
        ? raw.lastExportDirectory
        : null,
    window: readWindow(raw.window)
  }
}

export type Rectangle = { x: number; y: number; width: number; height: number }

/**
 * Ramène une fenêtre mémorisée dans une zone d'écran réellement disponible.
 * Sans cela, débrancher l'écran externe sur lequel l'application était ouverte
 * la fait réapparaître hors du bureau visible.
 */
export function fitBoundsToScreens(
  bounds: WindowBounds,
  workAreas: Rectangle[]
): { width: number; height: number; x?: number; y?: number } {
  const width = Math.max(MIN_WINDOW.width, bounds.width)
  const height = Math.max(MIN_WINDOW.height, bounds.height)
  if (bounds.x === null || bounds.y === null || workAreas.length === 0) {
    return { width, height }
  }

  const visible = workAreas.some((area) => {
    const overlapX = Math.min(bounds.x! + width, area.x + area.width) - Math.max(bounds.x!, area.x)
    const overlapY =
      Math.min(bounds.y! + height, area.y + area.height) - Math.max(bounds.y!, area.y)
    // Au moins un coin substantiel de la fenêtre doit rester attrapable.
    return overlapX > 120 && overlapY > 60
  })

  if (visible) return { width, height, x: bounds.x, y: bounds.y }

  const primary = workAreas[0]
  return {
    width: Math.min(width, primary.width),
    height: Math.min(height, primary.height),
    x: Math.round(primary.x + (primary.width - Math.min(width, primary.width)) / 2),
    y: Math.round(primary.y + (primary.height - Math.min(height, primary.height)) / 2)
  }
}
