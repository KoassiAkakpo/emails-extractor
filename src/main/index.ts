import { app, BrowserWindow, nativeTheme, screen, session, shell } from 'electron'
import { join } from 'node:path'
import { fitBoundsToScreens, type WindowBounds } from '../shared/preferences'
import { configureAboutPanel } from './about'
import { registerIpc } from './ipc'
import { buildMenu } from './menu'
import { PersistentStore, storeFilePath } from './store'

// electron-vite expose l'URL du serveur de dev ; absente = build packagé.
const RENDERER_URL = process.env['ELECTRON_RENDERER_URL']

const BG_LIGHT = '#F3F4F1'
const BG_DARK = '#14171A'
const DEFAULT_SIZE = { width: 1240, height: 860 }

const store = new PersistentStore(storeFilePath(app.getPath('userData')))

function rememberBounds(window: BrowserWindow): void {
  if (window.isDestroyed()) return
  const maximized = window.isMaximized()
  // En plein écran ou agrandie, on garde la dernière géométrie « normale »
  // pour ne pas rouvrir une fenêtre de la taille d'un bandeau.
  const bounds = maximized || window.isFullScreen() ? window.getNormalBounds() : window.getBounds()
  const next: WindowBounds = {
    width: bounds.width,
    height: bounds.height,
    x: bounds.x,
    y: bounds.y,
    maximized
  }
  store.setPreferences({ window: next })
}

function createWindow(): BrowserWindow {
  const saved = store.preferences.window
  const workAreas = screen.getAllDisplays().map((display) => display.workArea)
  const geometry = saved
    ? fitBoundsToScreens(saved, workAreas)
    : { width: DEFAULT_SIZE.width, height: DEFAULT_SIZE.height }

  const window = new BrowserWindow({
    ...geometry,
    minWidth: 780,
    minHeight: 560,
    show: false,
    backgroundColor: nativeTheme.shouldUseDarkColors ? BG_DARK : BG_LIGHT,
    title: "Extracteur d'emails",
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false
    }
  })

  if (saved?.maximized) window.maximize()

  window.once('ready-to-show', () => window.show())

  let boundsTimer: NodeJS.Timeout | null = null
  const scheduleRemember = () => {
    if (boundsTimer) clearTimeout(boundsTimer)
    boundsTimer = setTimeout(() => rememberBounds(window), 300)
  }
  window.on('resize', scheduleRemember)
  window.on('move', scheduleRemember)
  window.on('maximize', scheduleRemember)
  window.on('unmaximize', scheduleRemember)
  window.on('close', () => {
    if (boundsTimer) clearTimeout(boundsTimer)
    rememberBounds(window)
  })

  // Aucune navigation sortante : l'app est hors ligne par conception.
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url)
    return { action: 'deny' }
  })

  window.webContents.on('will-navigate', (event, url) => {
    const allowed = RENDERER_URL ? url.startsWith(RENDERER_URL) : url.startsWith('file://')
    if (!allowed) event.preventDefault()
  })

  if (RENDERER_URL) {
    void window.loadURL(RENDERER_URL)
  } else {
    void window.loadFile(join(__dirname, '../renderer/index.html'))
  }

  return window
}

app.whenReady().then(async () => {
  await store.load()
  nativeTheme.themeSource = store.preferences.theme
  configureAboutPanel()

  // Refus systématique des permissions web (caméra, géoloc, notifications…).
  session.defaultSession.setPermissionRequestHandler((_wc, _permission, callback) =>
    callback(false)
  )

  const focusedWindow = (): BrowserWindow | null =>
    BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0] ?? null

  createWindow()
  registerIpc(store, focusedWindow)
  buildMenu(focusedWindow, store)

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  // macOS : l'app survit à la fermeture de sa fenêtre. Windows : on quitte.
  if (process.platform !== 'darwin') app.quit()
})

// Dernière chance d'écrire les préférences avant la fermeture.
let flushed = false
app.on('before-quit', (event) => {
  if (flushed) return
  event.preventDefault()
  // La géométrie n'est plus enregistrée que sur déplacement ou redimensionnement :
  // on la relève une dernière fois pour couvrir une fenêtre jamais bougée.
  for (const window of BrowserWindow.getAllWindows()) rememberBounds(window)
  void store.flush().finally(() => {
    flushed = true
    app.quit()
  })
})

// Interdit la création de webviews et de nouvelles fenêtres non prévues.
app.on('web-contents-created', (_event, contents) => {
  contents.on('will-attach-webview', (event) => event.preventDefault())
})
