import type { Contact } from './core/types'
import { localStore } from './local-store'

const DEBOUNCE_MS = 1200

let timer: number | undefined

/**
 * Enregistre le travail en cours, en différé : la sauvegarde ne doit pas suivre
 * chaque frappe. `LocalStore` ignore l'appel si l'utilisateur a désactivé la
 * restauration.
 */
export function scheduleSessionSave(text: string, contacts: Contact[]): void {
  if (timer !== undefined) window.clearTimeout(timer)
  timer = window.setTimeout(() => {
    void localStore.saveSession(
      text.length === 0 && contacts.length === 0 ? null : { text, contacts }
    )
  }, DEBOUNCE_MS)
}

export function clearSession(): void {
  if (timer !== undefined) window.clearTimeout(timer)
  void localStore.saveSession(null)
}

/**
 * Force l'écriture avant que l'onglet ne disparaisse. Sans cela, fermer l'onglet
 * dans la seconde qui suit une frappe perdait le travail : le minuteur différé
 * n'a jamais l'occasion de se déclencher.
 */
export function flushSessionOnUnload(read: () => { text: string; contacts: Contact[] }): void {
  const flush = (): void => {
    if (timer === undefined) return
    window.clearTimeout(timer)
    timer = undefined
    const { text, contacts } = read()
    void localStore.saveSession(
      text.length === 0 && contacts.length === 0 ? null : { text, contacts }
    )
  }
  // `pagehide` couvre la fermeture, la navigation et la mise en cache de page ;
  // `visibilitychange` attrape le passage en arrière-plan sur mobile.
  window.addEventListener('pagehide', flush)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flush()
  })
}
