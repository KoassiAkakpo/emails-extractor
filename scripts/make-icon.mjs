/**
 * Génère build/icon.png (1024×1024) en faisant rastériser un SVG par Electron.
 * electron-builder en dérive ensuite le .icns (macOS) et le .ico (Windows).
 *
 *   npm run icon
 *
 * Le SVG reprend les jetons de couleur de l'application : fond vert accent,
 * enveloppe couleur papier, pastille dorée pour l'adresse extraite.
 */
import { app, BrowserWindow } from 'electron'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const SIZE = 1024
const OUTPUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'build', 'icon.png')

const svg = `
<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 1024 1024">
  <defs>
    <linearGradient id="fond" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#2A8A72"/>
      <stop offset="100%" stop-color="#175A4A"/>
    </linearGradient>
  </defs>
  <rect x="0" y="0" width="1024" height="1024" rx="228" fill="url(#fond)"/>
  <g transform="translate(512 500)">
    <rect x="-300" y="-190" width="600" height="380" rx="34" fill="#F3F4F1"/>
    <path d="M-300 -156 L0 60 L300 -156" fill="none" stroke="#175A4A" stroke-width="34"
          stroke-linejoin="round" stroke-linecap="round"/>
    <circle cx="232" cy="150" r="92" fill="#9C7A3C"/>
    <path d="M196 150 l28 30 l56 -62" fill="none" stroke="#F3F4F1" stroke-width="26"
          stroke-linecap="round" stroke-linejoin="round"/>
  </g>
</svg>`

const page = `<!doctype html><meta charset="utf-8">
<style>html,body{margin:0;padding:0;background:transparent;width:${SIZE}px;height:${SIZE}px}</style>
${svg}`

app.disableHardwareAcceleration()

app.whenReady().then(async () => {
  const window = new BrowserWindow({
    width: SIZE,
    height: SIZE,
    show: false,
    frame: false,
    transparent: true,
    webPreferences: { offscreen: true }
  })

  await window.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(page)}`)
  // Laisse le temps au moteur de rendre le SVG avant la capture.
  await new Promise((resolve) => setTimeout(resolve, 700))

  const captured = await window.webContents.capturePage({ x: 0, y: 0, width: SIZE, height: SIZE })
  // Sur écran Retina la capture sort en 2048 px : on normalise pour que le
  // fichier produit soit le même quelle que soit la machine.
  const image =
    captured.getSize().width === SIZE ? captured : captured.resize({ width: SIZE, height: SIZE })
  const png = image.toPNG()
  if (png.length < 2000) {
    console.error('Capture vide : le rendu hors écran n’a rien produit.')
    app.exit(1)
    return
  }
  await mkdir(dirname(OUTPUT), { recursive: true })
  await writeFile(OUTPUT, png)
  console.log(
    `icône écrite : ${OUTPUT} (${(png.length / 1024).toFixed(0)} Ko, ${image.getSize().width}px)`
  )
  app.exit(0)
})
