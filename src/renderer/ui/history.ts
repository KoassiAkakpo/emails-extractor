import type { HistoryEntry } from '../../shared/history'

const dateFormat = new Intl.DateTimeFormat('fr-FR', {
  dateStyle: 'short',
  timeStyle: 'short'
})

const formatDate = (iso: string): string => {
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? '' : dateFormat.format(date)
}

export type HistoryHandlers = {
  onReload(entry: HistoryEntry): void
  onRemove(id: string): void
}

/** Rend la liste d'historique ; aucune donnée n'est injectée en HTML. */
export function renderHistory(
  container: HTMLElement,
  entries: HistoryEntry[],
  handlers: HistoryHandlers
): void {
  container.textContent = ''

  if (entries.length === 0) {
    const empty = document.createElement('div')
    empty.className = 'history-empty'
    empty.textContent = 'Aucune extraction enregistrée pour le moment.'
    container.appendChild(empty)
    return
  }

  for (const entry of entries) {
    const item = document.createElement('div')
    item.className = 'history-item'

    const meta = document.createElement('div')
    meta.className = 'meta'
    const label = document.createElement('span')
    label.className = 'label'
    label.textContent = entry.label
    const when = document.createElement('span')
    when.className = 'when'
    when.textContent = formatDate(entry.date)
    meta.append(label, when)

    const count = document.createElement('span')
    count.className = 'count'
    count.textContent = String(entry.count)

    const reload = document.createElement('button')
    reload.textContent = 'Recharger'
    reload.disabled = !entry.reloadable
    reload.title = entry.reloadable
      ? 'Remplacer le résultat courant par cette extraction'
      : 'Extraction trop volumineuse : seule sa trace a été conservée'
    reload.addEventListener('click', () => handlers.onReload(entry))

    const remove = document.createElement('button')
    remove.textContent = 'Supprimer'
    remove.setAttribute('aria-label', `Supprimer l'extraction du ${formatDate(entry.date)}`)
    remove.addEventListener('click', () => handlers.onRemove(entry.id))

    item.append(meta, count, reload, remove)
    container.appendChild(item)
  }
}
