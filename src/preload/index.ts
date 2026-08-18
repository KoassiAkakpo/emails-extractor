import { contextBridge, ipcRenderer } from 'electron'
import {
  MENU_ACTIONS,
  type Contact,
  type ImportResult,
  type MenuAction,
  type SaveRequest,
  type SaveResult
} from '../shared/types'
import type { Preferences } from '../shared/preferences'
import type { HistoryEntry } from '../shared/history'

export type Session = { text: string; contacts: Contact[] }

/**
 * Surface exposée au renderer : nominative et minimale. Pas d'`ipcRenderer`
 * brut, pas de passerelle générique `invoke(channel, …)`.
 */
const api = {
  platform: process.platform,

  /** S'abonne aux actions de menu. Renvoie la fonction de désabonnement. */
  onMenuAction(handler: (action: MenuAction) => void): () => void {
    const listener = (_event: unknown, action: unknown) => {
      // Filtrage côté preload : seules les actions connues franchissent le pont.
      if (typeof action === 'string' && (MENU_ACTIONS as readonly string[]).includes(action)) {
        handler(action as MenuAction)
      }
    }
    ipcRenderer.on('menu:action', listener)
    return () => {
      ipcRenderer.removeListener('menu:action', listener)
    }
  },

  /** Signale un changement de préférence décidé ailleurs (menu Apparence). */
  onPreferencesChanged(handler: (preferences: Preferences) => void): () => void {
    const listener = (_event: unknown, preferences: Preferences) => handler(preferences)
    ipcRenderer.on('prefs:changed', listener)
    return () => {
      ipcRenderer.removeListener('prefs:changed', listener)
    }
  },

  /** Ouvre le dialogue de sélection et renvoie les octets des fichiers choisis. */
  openFiles(): Promise<ImportResult> {
    return ipcRenderer.invoke('files:open')
  },

  /** Ouvre le dialogue d'enregistrement et écrit le contenu fourni. */
  saveExport(request: SaveRequest): Promise<SaveResult> {
    return ipcRenderer.invoke('export:save', request)
  },

  getPreferences(): Promise<Preferences> {
    return ipcRenderer.invoke('prefs:get')
  },

  setPreferences(patch: Partial<Preferences>): Promise<Preferences> {
    return ipcRenderer.invoke('prefs:set', patch)
  },

  getHistory(): Promise<HistoryEntry[]> {
    return ipcRenderer.invoke('history:get')
  },

  addHistory(entry: {
    id: string
    date: string
    label: string
    contacts: Contact[]
  }): Promise<HistoryEntry[]> {
    return ipcRenderer.invoke('history:add', entry)
  },

  removeHistory(id: string): Promise<HistoryEntry[]> {
    return ipcRenderer.invoke('history:remove', id)
  },

  clearHistory(): Promise<HistoryEntry[]> {
    return ipcRenderer.invoke('history:clear')
  },

  getSession(): Promise<Session | null> {
    return ipcRenderer.invoke('session:get')
  },

  saveSession(session: Session | null): Promise<void> {
    return ipcRenderer.invoke('session:save', session)
  }
}

export type ExtractorApi = typeof api

contextBridge.exposeInMainWorld('api', api)
