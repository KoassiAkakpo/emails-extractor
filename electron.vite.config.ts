import { resolve } from 'node:path'
import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import type { Plugin } from 'vite'

/**
 * La CSP est injectée au build : en dev, Vite crée les styles via JS (donc
 * 'unsafe-inline' sur style-src) et parle à son serveur HMR en WebSocket.
 * En production, aucune de ces tolérances n'est nécessaire.
 */
const CSP_DEV =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; " +
  "img-src 'self' data:; font-src 'self'; connect-src 'self' ws:; " +
  "object-src 'none'; base-uri 'none'; form-action 'none'"

const CSP_PROD =
  "default-src 'self'; script-src 'self'; style-src 'self'; " +
  "img-src 'self' data:; font-src 'self'; connect-src 'none'; " +
  "object-src 'none'; base-uri 'none'; form-action 'none'"

function cspPlugin(): Plugin {
  let isDev = false
  return {
    name: 'inject-csp',
    configResolved(config) {
      isDev = config.command === 'serve'
    },
    transformIndexHtml(html) {
      return html.replace(
        '<!--%CSP%-->',
        `<meta http-equiv="Content-Security-Policy" content="${isDev ? CSP_DEV : CSP_PROD}">`
      )
    }
  }
}

/**
 * `electron` doit rester externe : sans cela le wrapper npm du paquet
 * (qui télécharge le binaire) est inliné dans le bundle et `app` est undefined.
 *
 * Sortie CommonJS imposée pour main et preload : un preload `sandbox: true`
 * ne peut pas être un module ESM côté Electron.
 */
const nodeBuild = (input: string) => ({
  rollupOptions: {
    input,
    external: ['electron'],
    output: { format: 'cjs' as const, entryFileNames: '[name].js' }
  }
})

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin()],
    build: nodeBuild(resolve(__dirname, 'src/main/index.ts'))
  },
  preload: {
    plugins: [externalizeDepsPlugin()],
    build: nodeBuild(resolve(__dirname, 'src/preload/index.ts'))
  },
  renderer: {
    root: resolve(__dirname, 'src/renderer'),
    plugins: [cspPlugin()],
    build: {
      rollupOptions: { input: resolve(__dirname, 'src/renderer/index.html') }
    }
  }
})
