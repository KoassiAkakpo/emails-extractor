import type { Command } from '../core/types'
import { shortcutLabel } from '../shortcuts'

type Entry = { command: Command; label: string } | 'separator'

/**
 * Contenu du menu de l'application. Reprend les entrées des menus natifs
 * macOS/Windows du §4.1 de FEATURE.md, moins celles que le navigateur assure
 * déjà lui-même (annuler, copier, coller, zoom, plein écran, rechargement).
 */
const ENTRIES: Entry[] = [
  { command: 'open', label: 'Ouvrir des fichiers…' },
  { command: 'extract', label: 'Extraire les emails' },
  { command: 'example', label: 'Charger un exemple' },
  { command: 'clear', label: 'Effacer' },
  'separator',
  { command: 'export-last', label: 'Exporter (dernier format)' },
  { command: 'export-csv', label: 'Exporter en CSV…' },
  { command: 'export-xlsx', label: 'Exporter en Excel…' },
  { command: 'export-vcf', label: 'Exporter en vCard…' },
  'separator',
  { command: 'copy-emails', label: 'Copier les adresses seules' },
  { command: 'copy-table', label: 'Copier le tableau (TSV)' },
  { command: 'copy-csv', label: 'Copier en CSV' },
  { command: 'focus-search', label: 'Rechercher dans le tableau' },
  'separator',
  { command: 'history', label: 'Historique des extractions' },
  { command: 'preferences', label: 'Préférences…' },
  { command: 'install', label: "Installer l'application" },
  { command: 'about', label: "À propos d'Emails Extractor" }
]

export type MenuOptions = {
  button: HTMLButtonElement
  panel: HTMLDivElement
  run: (command: Command) => void
  /** Commandes momentanément indisponibles (aucun contact, par exemple). */
  isDisabled?: (command: Command) => boolean
  /** Commandes à masquer complètement (l'installation, hors navigateur qui la propose). */
  isHidden?: (command: Command) => boolean
}

/**
 * Menu déroulant de l'application, construit en DOM (jamais par chaîne : les
 * libellés sont fixes, mais la règle du dépôt vaut aussi pour eux).
 */
export function installMenu(options: MenuOptions): { close: () => void } {
  const { button, panel, run } = options
  const items = new Map<Command, HTMLButtonElement>()

  for (const entry of ENTRIES) {
    if (entry === 'separator') {
      const separator = document.createElement('div')
      separator.className = 'menu-separator'
      separator.setAttribute('role', 'separator')
      panel.appendChild(separator)
      continue
    }
    const item = document.createElement('button')
    item.className = 'menu-item'
    item.type = 'button'
    item.setAttribute('role', 'menuitem')

    const label = document.createElement('span')
    label.textContent = entry.label
    item.appendChild(label)

    const shortcut = shortcutLabel(entry.command)
    if (shortcut) {
      const hint = document.createElement('kbd')
      hint.textContent = shortcut
      item.appendChild(hint)
    }

    item.addEventListener('click', () => {
      close()
      run(entry.command)
    })
    items.set(entry.command, item)
    panel.appendChild(item)
  }

  const close = (): void => {
    panel.classList.add('is-hidden')
    button.setAttribute('aria-expanded', 'false')
  }

  const open = (): void => {
    for (const [command, item] of items) {
      item.classList.toggle('is-hidden', options.isHidden?.(command) === true)
      item.disabled = options.isDisabled?.(command) === true
    }
    panel.classList.remove('is-hidden')
    button.setAttribute('aria-expanded', 'true')
    panel.querySelector<HTMLButtonElement>('.menu-item:not(.is-hidden):not([disabled])')?.focus()
  }

  button.setAttribute('aria-haspopup', 'menu')
  button.setAttribute('aria-expanded', 'false')
  panel.setAttribute('role', 'menu')

  button.addEventListener('click', (event) => {
    event.stopPropagation()
    if (panel.classList.contains('is-hidden')) open()
    else close()
  })

  // Un clic ailleurs referme, comme un menu natif perd le focus.
  document.addEventListener('click', (event) => {
    if (panel.classList.contains('is-hidden')) return
    if (!panel.contains(event.target as Node)) close()
  })

  panel.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    event.preventDefault()
    const usable = Array.from(
      panel.querySelectorAll<HTMLButtonElement>('.menu-item:not(.is-hidden):not([disabled])')
    )
    const index = usable.indexOf(document.activeElement as HTMLButtonElement)
    const next = event.key === 'ArrowDown' ? index + 1 : index - 1
    usable[(next + usable.length) % usable.length]?.focus()
  })

  return { close }
}
