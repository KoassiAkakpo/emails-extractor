import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { DEFAULT_PREFERENCES, mergePreferences, type Preferences } from '../shared/preferences'
import { readHistory, type HistoryEntry } from '../shared/history'
import type { Contact } from '../shared/types'

export type Session = {
  text: string
  contacts: Contact[]
}

/** Bornes de sauvegarde de session : au-delà, on ne restaure pas. */
const MAX_SESSION_TEXT = 4 * 1024 * 1024
const MAX_SESSION_CONTACTS = 20000

type Persisted = {
  preferences: Preferences
  history: HistoryEntry[]
  session: Session | null
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

function readSession(raw: unknown): Session | null {
  if (!isRecord(raw)) return null
  const text = typeof raw.text === 'string' ? raw.text : ''
  const contacts = Array.isArray(raw.contacts)
    ? raw.contacts.filter(
        (contact): contact is Contact =>
          isRecord(contact) && typeof contact.name === 'string' && typeof contact.email === 'string'
      )
    : []
  if (!text && contacts.length === 0) return null
  return {
    text: text.slice(0, MAX_SESSION_TEXT),
    contacts: contacts.slice(0, MAX_SESSION_CONTACTS)
  }
}

/**
 * Stockage JSON des préférences, de l'historique et de la session.
 *
 * Le chemin est injecté plutôt que lu depuis `app.getPath` : ce module reste
 * ainsi testable sans Electron. Les écritures passent par un fichier temporaire
 * puis un renommage, pour qu'une coupure ne laisse jamais un fichier tronqué,
 * et sont regroupées pour ne pas écrire à chaque frappe.
 */
export class PersistentStore {
  private state: Persisted = {
    preferences: { ...DEFAULT_PREFERENCES },
    history: [],
    session: null
  }
  private saveTimer: NodeJS.Timeout | null = null
  private saving: Promise<void> = Promise.resolve()

  constructor(
    private readonly filePath: string,
    private readonly debounceMs = 400
  ) {}

  async load(): Promise<void> {
    try {
      const raw = JSON.parse(await readFile(this.filePath, 'utf8')) as unknown
      const source = isRecord(raw) ? raw : {}
      this.state = {
        preferences: mergePreferences(source.preferences),
        history: readHistory(source.history),
        session: readSession(source.session)
      }
    } catch {
      // Fichier absent au premier lancement, ou illisible : on repart des
      // valeurs par défaut plutôt que d'empêcher le démarrage.
      this.state = { preferences: { ...DEFAULT_PREFERENCES }, history: [], session: null }
    }
  }

  get preferences(): Preferences {
    return this.state.preferences
  }

  get history(): HistoryEntry[] {
    return this.state.history
  }

  get session(): Session | null {
    return this.state.session
  }

  setPreferences(patch: Partial<Preferences>): Preferences {
    this.state.preferences = mergePreferences({ ...this.state.preferences, ...patch })
    this.scheduleSave()
    return this.state.preferences
  }

  setHistory(history: HistoryEntry[]): HistoryEntry[] {
    this.state.history = history
    this.scheduleSave()
    return this.state.history
  }

  setSession(session: Session | null): void {
    this.state.session = session
      ? {
          text: session.text.slice(0, MAX_SESSION_TEXT),
          contacts: session.contacts
            .slice(0, MAX_SESSION_CONTACTS)
            .map(({ name, email }) => ({ name, email }))
        }
      : null
    this.scheduleSave()
  }

  private scheduleSave(): void {
    if (this.saveTimer) clearTimeout(this.saveTimer)
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null
      void this.flush()
    }, this.debounceMs)
  }

  /** Écrit immédiatement ; appelée aussi à la fermeture de l'application. */
  async flush(): Promise<void> {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer)
      this.saveTimer = null
    }
    this.saving = this.saving.then(async () => {
      const payload = JSON.stringify(this.state, null, 2)
      const temporary = `${this.filePath}.tmp`
      try {
        await mkdir(dirname(this.filePath), { recursive: true })
        await writeFile(temporary, payload, 'utf8')
        await rename(temporary, this.filePath)
      } catch {
        // Disque plein ou dossier en lecture seule : perdre les préférences
        // est acceptable, planter au moment de quitter ne l'est pas.
      }
    })
    return this.saving
  }
}

export const storeFilePath = (userDataDirectory: string): string =>
  join(userDataDirectory, 'preferences.json')
