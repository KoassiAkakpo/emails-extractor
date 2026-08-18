import type { Contact } from '../shared/types'

const DEBOUNCE_MS = 1200

let timer: number | undefined

/**
 * Enregistre le travail en cours, en différé : la sauvegarde ne doit pas suivre
 * chaque frappe. Le process principal ignore l'appel si l'utilisateur a
 * désactivé la restauration.
 */
export function scheduleSessionSave(text: string, contacts: Contact[]): void {
  if (timer !== undefined) window.clearTimeout(timer)
  timer = window.setTimeout(() => {
    void window.api.saveSession(
      text.length === 0 && contacts.length === 0 ? null : { text, contacts }
    )
  }, DEBOUNCE_MS)
}

export function clearSession(): void {
  if (timer !== undefined) window.clearTimeout(timer)
  void window.api.saveSession(null)
}
