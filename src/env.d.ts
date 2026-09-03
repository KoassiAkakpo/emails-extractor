/**
 * Déclarations d'environnement. Le projet web est typé sans `@types/node` ni
 * `vite/client` : on déclare donc à la main le peu qu'on utilise du bundler,
 * plutôt que d'ouvrir la porte à des types serveur dans du code de navigateur.
 */

/** Version de package.json, injectée au build par `define`. */
declare const __APP_VERSION__: string

interface ImportMetaEnv {
  readonly DEV: boolean
  readonly PROD: boolean
  /** Chemin public de l'application, `./` ici. */
  readonly BASE_URL: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
