import type { ThemeChoice } from './core/preferences'

/**
 * Applique le thème choisi. Remplace `nativeTheme.themeSource` : le CSS gère
 * déjà `[data-theme]` et `prefers-color-scheme`, il suffit donc de poser
 * l'attribut — ou de le retirer pour laisser le système décider.
 */
export function applyTheme(choice: ThemeChoice): void {
  const root = document.documentElement
  if (choice === 'system') {
    delete root.dataset.theme
  } else {
    root.dataset.theme = choice
  }
}
