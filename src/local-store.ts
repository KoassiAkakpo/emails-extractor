import { DEFAULT_PREFERENCES, mergePreferences, type Preferences } from './core/preferences'
import {
  addHistoryEntry,
  readHistory,
  removeHistoryEntry,
  type HistoryEntry,
  type NewHistoryEntry
} from './core/history'
import { boundSession, readSession, type Session } from './core/session'
import { browserKv, type Kv } from './platform/kv'

/** Sous-ensemble de `Storage` réellement utilisé, pour pouvoir le simuler. */
export type SyncStorage = {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

const PREFERENCES_KEY = 'emails-extractor:preferences'
const HISTORY_KEY = 'history'
const SESSION_KEY = 'session'

/**
 * Préférences, historique et session, stockés dans le navigateur.
 *
 * Deux stockages, pour deux natures de données : les préférences sont minuscules
 * et doivent être lisibles avant le premier rendu (le thème en dépend), donc
 * `localStorage`, synchrone ; l'historique et la session pèsent potentiellement
 * plusieurs mégaoctets, donc IndexedDB.
 *
 * Les deux dépendances sont injectées plutôt que lues depuis `window` : c'est ce
 * qui rend ce module testable hors navigateur, comme l'était son prédécesseur
 * Electron qui recevait son chemin de fichier en paramètre.
 */
export class LocalStore {
  private cached: Preferences
  private history: HistoryEntry[] | null = null

  constructor(
    private readonly storage: SyncStorage | null,
    private readonly kv: Kv
  ) {
    this.cached = this.readPreferences()
  }

  private readPreferences(): Preferences {
    if (!this.storage) return { ...DEFAULT_PREFERENCES }
    try {
      const raw = this.storage.getItem(PREFERENCES_KEY)
      return mergePreferences(raw === null ? null : JSON.parse(raw))
    } catch {
      // Entrée absente, illisible, ou stockage refusé par le navigateur :
      // on repart des valeurs par défaut plutôt que d'empêcher le démarrage.
      return { ...DEFAULT_PREFERENCES }
    }
  }

  get preferences(): Preferences {
    return this.cached
  }

  /** Applique un changement et l'écrit aussitôt ; l'écriture est minuscule. */
  setPreferences(patch: Partial<Preferences>): Preferences {
    this.cached = mergePreferences({ ...this.cached, ...patch })
    try {
      this.storage?.setItem(PREFERENCES_KEY, JSON.stringify(this.cached))
    } catch {
      // Quota atteint ou mode privé : perdre une préférence est acceptable,
      // interrompre l'action de l'utilisateur ne l'est pas.
    }
    return this.cached
  }

  async getHistory(): Promise<HistoryEntry[]> {
    if (!this.history) this.history = readHistory(await this.kv.read(HISTORY_KEY))
    return this.history
  }

  private async writeHistory(entries: HistoryEntry[]): Promise<HistoryEntry[]> {
    this.history = entries
    await this.kv.write(HISTORY_KEY, entries)
    return entries
  }

  async addHistory(entry: NewHistoryEntry): Promise<HistoryEntry[]> {
    return this.writeHistory(addHistoryEntry(await this.getHistory(), entry))
  }

  async removeHistory(id: string): Promise<HistoryEntry[]> {
    return this.writeHistory(removeHistoryEntry(await this.getHistory(), id))
  }

  async clearHistory(): Promise<HistoryEntry[]> {
    return this.writeHistory([])
  }

  async getSession(): Promise<Session | null> {
    if (!this.cached.restoreSession) return null
    return readSession(await this.kv.read(SESSION_KEY))
  }

  async saveSession(session: Session | null): Promise<void> {
    if (!this.cached.restoreSession) return
    await this.kv.write(SESSION_KEY, boundSession(session))
  }

  /**
   * Efface tout ce qui a été écrit sur cet appareil. L'historique et la session
   * contiennent des adresses email : cette porte de sortie est obligatoire.
   */
  async clearEverything(): Promise<void> {
    this.history = []
    try {
      this.storage?.removeItem(PREFERENCES_KEY)
    } catch {
      // Voir setPreferences : un stockage refusé n'a rien à effacer.
    }
    this.cached = { ...DEFAULT_PREFERENCES }
    await this.kv.clear()
  }
}

const availableStorage = (): SyncStorage | null => {
  try {
    // Le simple accès jette quand les données de site sont bloquées.
    return window.localStorage
  } catch {
    return null
  }
}

export const localStore = new LocalStore(availableStorage(), browserKv())
