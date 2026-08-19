import {
  app,
  Menu,
  nativeTheme,
  shell,
  type BrowserWindow,
  type MenuItemConstructorOptions
} from 'electron'
import type { MenuAction } from '../shared/types'
import type { ThemeChoice } from '../shared/preferences'
import { APP_DISPLAY_NAME } from './about'
import { broadcastPreferences } from './ipc'
import type { PersistentStore } from './store'

const isMac = process.platform === 'darwin'

/**
 * Construit le menu natif. Chaque entrée métier envoie une action au renderer :
 * tout ce qui est dans le menu existe aussi comme bouton dans l'interface.
 */
export function buildMenu(targetWindow: () => BrowserWindow | null, store: PersistentStore): void {
  const rebuild = () => buildMenu(targetWindow, store)

  const setTheme = (theme: ThemeChoice) => () => {
    const preferences = store.setPreferences({ theme })
    nativeTheme.themeSource = theme
    // L'interface doit refléter le choix fait depuis le menu.
    broadcastPreferences(preferences)
    rebuild()
  }

  const themeItems: MenuItemConstructorOptions[] = (
    [
      ['system', 'Automatique (système)'],
      ['light', 'Clair'],
      ['dark', 'Sombre']
    ] as Array<[ThemeChoice, string]>
  ).map(([value, label]) => ({
    label,
    type: 'radio',
    checked: store.preferences.theme === value,
    click: setTheme(value)
  }))

  const send = (action: MenuAction) => () => {
    // Sur macOS l'app survit sans fenêtre : le menu reste actif alors qu'il n'y
    // a plus de renderer à qui parler.
    const target = targetWindow()
    if (!target || target.isDestroyed()) return
    target.webContents.send('menu:action', action)
  }

  const fileMenu: MenuItemConstructorOptions = {
    label: 'Fichier',
    submenu: [
      { label: 'Ouvrir des fichiers…', accelerator: 'CmdOrCtrl+O', click: send('open') },
      { label: 'Extraire les emails', accelerator: 'CmdOrCtrl+E', click: send('extract') },
      { label: 'Charger un exemple', click: send('example') },
      { type: 'separator' },
      {
        label: 'Exporter (dernier format)',
        accelerator: 'CmdOrCtrl+S',
        click: send('export-last')
      },
      {
        label: 'Exporter sous…',
        accelerator: 'CmdOrCtrl+Shift+S',
        click: send('export-csv')
      },
      { label: 'Exporter en Excel…', click: send('export-xlsx') },
      { label: 'Exporter en vCard…', click: send('export-vcf') },
      { type: 'separator' },
      { label: 'Historique des extractions', click: send('history') },
      ...(isMac
        ? []
        : ([
            { type: 'separator' },
            { label: 'Préférences…', accelerator: 'Ctrl+,', click: send('preferences') }
          ] as MenuItemConstructorOptions[])),
      { type: 'separator' },
      {
        label: 'Effacer',
        accelerator: isMac ? 'Cmd+Backspace' : 'Ctrl+Delete',
        click: send('clear')
      },
      { type: 'separator' },
      isMac ? { role: 'close', label: 'Fermer la fenêtre' } : { role: 'quit', label: 'Quitter' }
    ]
  }

  const editMenu: MenuItemConstructorOptions = {
    label: 'Édition',
    submenu: [
      { role: 'undo', label: 'Annuler' },
      { role: 'redo', label: 'Rétablir' },
      { type: 'separator' },
      { role: 'cut', label: 'Couper' },
      { role: 'copy', label: 'Copier' },
      { role: 'paste', label: 'Coller' },
      { role: 'selectAll', label: 'Tout sélectionner' },
      { type: 'separator' },
      {
        label: 'Copier le tableau (TSV)',
        accelerator: 'CmdOrCtrl+Shift+T',
        click: send('copy-table')
      },
      {
        label: 'Copier en CSV',
        click: send('copy-csv')
      },
      {
        label: 'Copier les adresses seules',
        accelerator: 'CmdOrCtrl+Shift+C',
        click: send('copy-emails')
      },
      { type: 'separator' },
      {
        label: 'Rechercher dans le tableau',
        accelerator: 'CmdOrCtrl+F',
        click: send('focus-search')
      }
    ]
  }

  const viewMenu: MenuItemConstructorOptions = {
    label: 'Affichage',
    submenu: [
      { role: 'reload', label: 'Recharger' },
      { role: 'toggleDevTools', label: 'Outils de développement' },
      { type: 'separator' },
      { role: 'resetZoom', label: 'Taille réelle' },
      { role: 'zoomIn', label: 'Agrandir' },
      { role: 'zoomOut', label: 'Réduire' },
      { type: 'separator' },
      { role: 'togglefullscreen', label: 'Plein écran' },
      { type: 'separator' },
      { label: 'Apparence', submenu: themeItems }
    ]
  }

  const helpMenu: MenuItemConstructorOptions = {
    role: 'help',
    label: 'Aide',
    submenu: [
      {
        label: 'Ouvrir le dossier des données',
        click: () => {
          void shell.openPath(app.getPath('userData'))
        }
      },
      ...(isMac
        ? []
        : ([
            { role: 'about', label: `À propos d'${APP_DISPLAY_NAME}` }
          ] as MenuItemConstructorOptions[]))
    ]
  }

  const template: MenuItemConstructorOptions[] = [
    ...(isMac
      ? ([
          {
            label: app.name,
            submenu: [
              { role: 'about', label: `À propos d'${APP_DISPLAY_NAME}` },
              { type: 'separator' },
              { label: 'Préférences…', accelerator: 'Cmd+,', click: send('preferences') },
              { type: 'separator' },
              { role: 'services', label: 'Services' },
              { type: 'separator' },
              { role: 'hide', label: 'Masquer' },
              { role: 'hideOthers', label: 'Masquer les autres' },
              { role: 'unhide', label: 'Tout afficher' },
              { type: 'separator' },
              { role: 'quit', label: 'Quitter' }
            ]
          }
        ] as MenuItemConstructorOptions[])
      : []),
    fileMenu,
    editMenu,
    viewMenu,
    ...(isMac
      ? ([
          {
            role: 'window',
            label: 'Fenêtre',
            submenu: [
              { role: 'minimize', label: 'Réduire' },
              { role: 'zoom', label: 'Zoom' },
              { type: 'separator' },
              { role: 'front', label: 'Tout ramener au premier plan' }
            ]
          }
        ] as MenuItemConstructorOptions[])
      : []),
    helpMenu
  ]

  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}
