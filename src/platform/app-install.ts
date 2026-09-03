/**
 * Installation et fonctionnement hors ligne.
 *
 * Le service worker met l'application entière en cache : après la première
 * visite elle démarre sans réseau, ce qui restitue la promesse « 100 % hors
 * ligne » de la version de bureau. Il n'est enregistré qu'en production — en
 * développement il servirait un vieux bundle et court-circuiterait le HMR.
 */

/** Événement propriétaire de Chromium, absent des types du DOM. */
type InstallPromptEvent = Event & {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

let pending: InstallPromptEvent | null = null

export function registerServiceWorker(): void {
  if (!import.meta.env.PROD) return
  if (!('serviceWorker' in navigator)) return
  window.addEventListener('load', () => {
    // Chemin relatif : l'application doit fonctionner sous un sous-dossier
    // (GitHub Pages sert le dépôt sous /emails-extractor/).
    void navigator.serviceWorker.register('./sw.js').catch(() => {
      // Cache indisponible (mode privé, origine non sécurisée) : l'application
      // fonctionne, elle ne fonctionnera simplement pas hors ligne.
    })
  })
}

/**
 * Surveille la possibilité d'installer l'application. Chromium l'annonce par
 * `beforeinstallprompt` ; Safari et Firefox n'exposent rien, l'entrée de menu
 * reste alors masquée plutôt que de mener à une impasse.
 */
export function watchInstallability(onChange: () => void): void {
  window.addEventListener('beforeinstallprompt', (event) => {
    // Sans cela Chromium affiche sa propre invite : on préfère notre entrée de
    // menu, déclenchée par l'utilisateur.
    event.preventDefault()
    pending = event as InstallPromptEvent
    onChange()
  })
  window.addEventListener('appinstalled', () => {
    pending = null
    onChange()
  })
}

export const canInstall = (): boolean => pending !== null

export async function promptInstall(): Promise<boolean> {
  if (!pending) return false
  const event = pending
  // L'invite n'est utilisable qu'une fois.
  pending = null
  await event.prompt()
  const { outcome } = await event.userChoice
  return outcome === 'accepted'
}
