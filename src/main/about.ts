import { app } from 'electron'
import { existsSync } from 'node:fs'
import { join } from 'node:path'

/**
 * Nom affiché de l'application. Volontairement distinct de `app.name`, qui
 * détermine le dossier de données : le changer déplacerait les préférences des
 * installations existantes.
 */
export const APP_DISPLAY_NAME = "Extracteur d'emails"

/** Doit rester aligné sur `copyright` dans electron-builder.yml. */
const COPYRIGHT = '© 2026 Koassi Akakpo'

/**
 * Renseigne le panneau « À propos ». Sans cet appel, Electron affiche ses
 * propres nom, version et copyright.
 *
 * L'icône n'en fait pas partie sur macOS : le système la lit dans le bundle de
 * l'application. Elle est donc correcte dans le build packagé (icon.icns), et
 * reste celle d'Electron en développement, puisque l'app tourne alors dans
 * Electron.app. `iconPath` n'est honoré que par Windows et Linux.
 */
export function configureAboutPanel(): void {
  const iconPath = app.isPackaged
    ? join(process.resourcesPath, 'icon.png')
    : join(app.getAppPath(), 'build', 'icon.png')

  app.setAboutPanelOptions({
    applicationName: APP_DISPLAY_NAME,
    applicationVersion: app.getVersion(),
    copyright: COPYRIGHT,
    credits: [
      'Extraction de couples nom / email depuis du texte ou des fichiers.',
      '',
      "Fonctionne entièrement hors ligne : aucune donnée n'est envoyée sur le",
      'réseau, et les préférences comme l’historique restent sur cet ordinateur.',
      '',
      `Electron ${process.versions.electron} · Chromium ${process.versions.chrome}`
    ].join('\n'),
    ...(existsSync(iconPath) ? { iconPath } : {})
  })
}
