import type { Command } from './core/types'

export const isApple = (): boolean =>
  /mac|iphone|ipad|ipod/i.test(navigator.platform || navigator.userAgent)

type Binding = {
  /** Touche telle que rapportée par `KeyboardEvent.key`, en minuscule. */
  key: string
  shift?: boolean
  command: Command
  /** Raccourci propre à une plateforme (§4.2 : `Cmd+⌫` contre `Ctrl+Suppr`). */
  only?: 'apple' | 'other'
}

/**
 * Raccourcis de l'application. Reprend la table du §4.2 de FEATURE.md, avec
 * `Cmd` sur Apple et `Ctrl` ailleurs.
 *
 * Trois d'entre eux étaient réservés à l'application dans la version de bureau
 * et sont ici disputés au navigateur : `Ctrl/Cmd+O`, `+S` et `+F` déclenchent
 * normalement ouvrir, enregistrer et rechercher dans la page. `preventDefault`
 * les récupère dans Chrome, Edge et Firefox. Safari garde `Cmd+,` (ses réglages)
 * et Firefox garde `Cmd+,` également : les préférences restent donc toujours
 * atteignables par le menu de la page, jamais par le raccourci seul.
 */
const BINDINGS: Binding[] = [
  { key: 'e', command: 'extract' },
  { key: 'o', command: 'open' },
  { key: 's', command: 'export-last' },
  { key: 's', shift: true, command: 'export-csv' },
  { key: 'f', command: 'focus-search' },
  { key: 'c', shift: true, command: 'copy-emails' },
  { key: 't', shift: true, command: 'copy-table' },
  { key: ',', command: 'preferences' },
  { key: 'backspace', command: 'clear', only: 'apple' },
  { key: 'delete', command: 'clear', only: 'other' }
]

const forPlatform = (apple: boolean): Binding[] =>
  BINDINGS.filter((binding) => !binding.only || (binding.only === 'apple') === apple)

/** Vrai si la frappe visait un champ de saisie plutôt que l'application. */
const isTyping = (target: EventTarget | null): boolean => {
  const node = target as HTMLElement | null
  if (!node) return false
  const tag = node.tagName
  return tag === 'TEXTAREA' || tag === 'INPUT' || tag === 'SELECT' || node.isContentEditable
}

/**
 * Branche les raccourcis sur les commandes. `Escape` reste géré par l'appelant :
 * il ferme les panneaux, ce qui n'est pas une commande du menu.
 */
export function installShortcuts(run: (command: Command) => void): void {
  const apple = isApple()
  const bindings = forPlatform(apple)

  document.addEventListener('keydown', (event) => {
    const modifier = apple ? event.metaKey : event.ctrlKey
    if (!modifier || event.altKey) return
    if (apple ? event.ctrlKey : event.metaKey) return

    const key = event.key.toLowerCase()
    const binding = bindings.find(
      (candidate) => candidate.key === key && Boolean(candidate.shift) === event.shiftKey
    )
    if (!binding) return

    // Cmd/Ctrl+Backspace supprime un mot dans un champ : on ne le vole pas.
    if (binding.command === 'clear' && isTyping(event.target)) return

    event.preventDefault()
    run(binding.command)
  })
}

/** Libellé d'un raccourci, pour l'afficher à côté de l'entrée de menu. */
export function shortcutLabel(command: Command): string | undefined {
  const apple = isApple()
  const binding = forPlatform(apple).find((candidate) => candidate.command === command)
  if (!binding) return undefined
  const modifier = apple ? '⌘' : 'Ctrl+'
  const shift = binding.shift ? (apple ? '⇧' : 'Maj+') : ''
  const key =
    binding.key === 'backspace'
      ? '⌫'
      : binding.key === 'delete'
        ? 'Suppr'
        : binding.key.toUpperCase()
  return `${modifier}${shift}${key}`
}
