import { BrowserWindow, ipcMain, nativeTheme } from 'electron'
import { dirname } from 'node:path'
import type { ExportFormat, ImportResult, SaveRequest, SaveResult } from '../shared/types'
import type { Preferences } from '../shared/preferences'
import { addHistoryEntry, removeHistoryEntry, type HistoryEntry } from '../shared/history'
import { openFiles, saveFile, type WriteRequest } from './files'
import type { PersistentStore, Session } from './store'

/** Politique d'écriture par format : elle appartient au process principal. */
const WRITE_POLICY: Record<ExportFormat, Omit<WriteRequest, 'defaultName' | 'text' | 'bytes'>> = {
  csv: {
    filters: [{ name: 'CSV (Excel, Google Sheets)', extensions: ['csv'] }],
    // BOM UTF-8 + CRLF sous Windows : sans quoi Excel FR casse les accents.
    bom: true,
    platformEol: true
  },
  xlsx: {
    filters: [{ name: 'Classeur Excel', extensions: ['xlsx'] }]
  },
  vcf: {
    // Le contenu vCard porte déjà ses CRLF, imposés par la spécification.
    filters: [{ name: 'vCard (Contacts, Outlook)', extensions: ['vcf'] }]
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

const isValidRequest = (value: unknown): value is SaveRequest => {
  if (!isRecord(value)) return false
  const request = value as Partial<SaveRequest>
  if (!request.format || !(request.format in WRITE_POLICY)) return false
  if (typeof request.defaultName !== 'string' || request.defaultName.length === 0) return false
  if (typeof request.text !== 'string' && !(request.bytes instanceof Uint8Array)) return false
  return true
}

/** Prévient l'interface qu'une préférence a changé hors de son contrôle. */
export function broadcastPreferences(preferences: Preferences): void {
  for (const window of BrowserWindow.getAllWindows()) {
    window.webContents.send('prefs:changed', preferences)
  }
}

export function registerIpc(
  store: PersistentStore,
  targetWindow: () => BrowserWindow | null
): void {
  ipcMain.handle('files:open', async (): Promise<ImportResult> => {
    const window = targetWindow()
    if (!window) return { files: [], errors: [] }
    return openFiles(window)
  })

  ipcMain.handle('export:save', async (_event, payload: unknown): Promise<SaveResult> => {
    const window = targetWindow()
    if (!window) return { ok: false, canceled: true }
    if (!isValidRequest(payload)) {
      return { ok: false, canceled: false, error: "Demande d'export invalide." }
    }
    const result = await saveFile(window, {
      ...WRITE_POLICY[payload.format],
      defaultName: payload.defaultName,
      text: payload.text,
      bytes: payload.bytes,
      defaultDirectory: store.preferences.lastExportDirectory ?? undefined
    })
    // Le prochain export s'ouvrira dans le même dossier.
    if (result.ok) store.setPreferences({ lastExportDirectory: dirname(result.path) })
    return result
  })

  ipcMain.handle('prefs:get', (): Preferences => store.preferences)

  ipcMain.handle('prefs:set', (_event, patch: unknown): Preferences => {
    const preferences = store.setPreferences(isRecord(patch) ? (patch as Partial<Preferences>) : {})
    nativeTheme.themeSource = preferences.theme
    return preferences
  })

  ipcMain.handle('history:get', (): HistoryEntry[] => store.history)

  ipcMain.handle('history:add', (_event, entry: unknown): HistoryEntry[] => {
    if (!isRecord(entry) || typeof entry.id !== 'string' || typeof entry.date !== 'string') {
      return store.history
    }
    const contacts = Array.isArray(entry.contacts)
      ? entry.contacts.filter(
          (contact): contact is { name: string; email: string } =>
            isRecord(contact) &&
            typeof contact.name === 'string' &&
            typeof contact.email === 'string'
        )
      : []
    return store.setHistory(
      addHistoryEntry(store.history, {
        id: entry.id,
        date: entry.date,
        label: typeof entry.label === 'string' ? entry.label : 'Extraction',
        contacts
      })
    )
  })

  ipcMain.handle('history:remove', (_event, id: unknown): HistoryEntry[] =>
    typeof id === 'string' ? store.setHistory(removeHistoryEntry(store.history, id)) : store.history
  )

  ipcMain.handle('history:clear', (): HistoryEntry[] => store.setHistory([]))

  ipcMain.handle('session:get', (): Session | null =>
    store.preferences.restoreSession ? store.session : null
  )

  ipcMain.handle('session:save', (_event, payload: unknown): void => {
    if (!store.preferences.restoreSession) return
    if (payload === null) {
      store.setSession(null)
      return
    }
    if (!isRecord(payload)) return
    const contacts = Array.isArray(payload.contacts)
      ? payload.contacts.filter(
          (contact): contact is { name: string; email: string } =>
            isRecord(contact) &&
            typeof contact.name === 'string' &&
            typeof contact.email === 'string'
        )
      : []
    store.setSession({
      text: typeof payload.text === 'string' ? payload.text : '',
      contacts
    })
  })
}
