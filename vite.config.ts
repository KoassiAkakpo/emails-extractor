import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { defineConfig, type Plugin } from 'vite'

const { version } = JSON.parse(
  readFileSync(resolve(import.meta.dirname, 'package.json'), 'utf8')
) as {
  version: string
}

/**
 * La CSP est injectée au build : en dev, Vite crée les styles via JS (donc
 * 'unsafe-inline' sur style-src) et parle à son serveur HMR en WebSocket.
 * En production, aucune de ces tolérances n'est nécessaire.
 *
 * `connect-src 'self'` reste indispensable au service worker, qui va chercher
 * les fichiers de l'application quand le cache est vide. Restreint à l'origine,
 * il n'ouvre aucune sortie vers un tiers : la garantie « aucune donnée sortante »
 * tient toujours.
 */
const CSP_COMMON =
  "default-src 'self'; script-src 'self'; img-src 'self' data:; font-src 'self'; " +
  "worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'none'; " +
  "form-action 'none'"

const CSP_DEV = `${CSP_COMMON}; style-src 'self' 'unsafe-inline'; connect-src 'self' ws:`
const CSP_PROD = `${CSP_COMMON}; style-src 'self'; connect-src 'self'`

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

const walk = (directory: string, root = directory): string[] =>
  readdirSync(directory).flatMap((entry) => {
    const path = join(directory, entry)
    return statSync(path).isDirectory() ? walk(path, root) : [relative(root, path)]
  })

/**
 * Écrit `dist/sw.js` à partir de `src/service-worker.js`, en y injectant la liste
 * réelle des fichiers construits et un nom de cache dérivé de leur contenu.
 *
 * Le service worker est produit à la fin plutôt que traité comme une entrée du
 * bundle : il doit connaître les noms empreintés des fichiers qu'il met en cache,
 * donc n'exister qu'une fois ceux-ci écrits. Le nom du cache dépend de l'empreinte
 * de l'ensemble : un déploiement qui ne change rien ne périme pas le cache des
 * visiteurs, un déploiement qui change quelque chose le périme entièrement.
 */
function serviceWorkerPlugin(): Plugin {
  let outDir = 'dist'
  return {
    name: 'service-worker',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir)
    },
    closeBundle() {
      const files = walk(outDir)
        .filter((file) => file !== 'sw.js')
        .map((file) => file.split('\\').join('/'))
        .sort()

      const digest = createHash('sha256')
      for (const file of files) digest.update(file).update(readFileSync(join(outDir, file)))

      const template = readFileSync(resolve(import.meta.dirname, 'src/service-worker.js'), 'utf8')
      // './' plutôt que './index.html' : c'est l'URL qu'une navigation demande.
      const precache = ['./', ...files.map((file) => `./${file}`)]

      writeFileSync(
        join(outDir, 'sw.js'),
        template
          .replaceAll(
            '__CACHE_NAME__',
            `emails-extractor-${version}-${digest.digest('hex').slice(0, 8)}`
          )
          .replaceAll('__PRECACHE__', JSON.stringify(precache, null, 2))
      )
    }
  }
}

export default defineConfig({
  // Chemins relatifs : la même construction fonctionne à la racine d'un domaine,
  // dans un sous-dossier (GitHub Pages) et même ouverte en `file://`.
  base: './',
  define: {
    __APP_VERSION__: JSON.stringify(version)
  },
  plugins: [cspPlugin(), serviceWorkerPlugin()],
  build: {
    outDir: 'dist',
    // Aucun asset inliné en data: URI : le service worker met en cache des
    // fichiers, et ce qui est inliné échappe à ce cache comme au cache HTTP.
    assetsInlineLimit: 0
  }
})
