import type { AnnotatedContact } from '../../shared/types'
import type { SortKey, Snapshot } from '../state'
import { STATUS_LABELS } from '../core/serialize'

/** Hauteur de ligne fixe : c'est ce qui rend la virtualisation possible. */
const ROW_HEIGHT = 34
const OVERSCAN = 8

export type TableHandlers = {
  onSort(key: SortKey): void
  onToggleSelect(id: number): void
  onToggleAll(selected: boolean): void
  onEdit(id: number, patch: { name?: string; email?: string }): void
  onRemove(id: number): void
  onFixDomain(id: number): void
}

type Column = {
  key: SortKey | null
  label: string
  className: string
}

const COLUMNS: Column[] = [
  { key: null, label: '', className: 'col-select' },
  { key: null, label: '#', className: 'col-index' },
  { key: 'name', label: 'Nom complet', className: 'col-name' },
  { key: 'email', label: 'Email', className: 'col-email' },
  { key: 'domain', label: 'Domaine', className: 'col-domain' },
  { key: 'status', label: 'Etat', className: 'col-status' },
  { key: null, label: '', className: 'col-actions' }
]

const element = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string
): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text !== undefined) node.textContent = text
  return node
}

/**
 * Tableau virtualisé : seules les lignes visibles existent dans le DOM, ce qui
 * garde l'affichage fluide à plusieurs dizaines de milliers de contacts.
 * Les cellules sont construites par API DOM et remplies via `textContent` :
 * aucune donnée d'email n'est interprétée comme du HTML.
 */
export class ContactsTable {
  private scroller: HTMLDivElement
  private body: HTMLTableSectionElement
  private topSpacer: HTMLTableRowElement
  private bottomSpacer: HTMLTableRowElement
  private headRow: HTMLTableRowElement
  private editing: { id: number; field: 'name' | 'email' } | null = null
  private rows: AnnotatedContact[] = []
  private selection = new Set<number>()
  private nearDuplicateIds = new Set<number>()
  private showSource = false
  private scheduled = false

  constructor(private handlers: TableHandlers) {
    this.scroller = element('div', 'table-wrap')
    const table = element('table')
    const head = element('thead')
    this.headRow = element('tr')
    head.appendChild(this.headRow)
    this.body = element('tbody')
    this.topSpacer = element('tr', 'spacer')
    this.topSpacer.appendChild(element('td'))
    this.bottomSpacer = element('tr', 'spacer')
    this.bottomSpacer.appendChild(element('td'))
    table.append(head, this.body)
    this.scroller.appendChild(table)

    this.scroller.addEventListener('scroll', () => this.scheduleRender())
    // La hauteur visible dépend maintenant de celle de la fenêtre : le nombre
    // de lignes à rendre doit être recalculé à chaque redimensionnement.
    new ResizeObserver(() => this.scheduleRender()).observe(this.scroller)
  }

  /** Le conteneur du tableau ; c'est l'appelant qui décide de son insertion. */
  rootElement(): HTMLElement {
    return this.scroller
  }

  private scheduleRender(): void {
    if (this.scheduled) return
    this.scheduled = true
    requestAnimationFrame(() => {
      this.scheduled = false
      this.renderRows()
    })
  }

  private buildHead(): void {
    this.headRow.textContent = ''
    const columns = this.visibleColumns()
    for (const column of columns) {
      const cell = element('th', column.className)
      if (column.className === 'col-select') {
        const checkbox = element('input') as HTMLInputElement
        checkbox.type = 'checkbox'
        checkbox.title = 'Tout sélectionner'
        checkbox.setAttribute('aria-label', 'Tout sélectionner')
        const visibleIds = this.rows.map((row) => row.id)
        checkbox.checked = visibleIds.length > 0 && visibleIds.every((id) => this.selection.has(id))
        checkbox.addEventListener('change', () => this.handlers.onToggleAll(checkbox.checked))
        cell.appendChild(checkbox)
      } else if (column.key) {
        cell.classList.add('sortable')
        cell.append(document.createTextNode(column.label))
        const arrow = element('span', 'arrow', this.arrowFor(column.key))
        cell.appendChild(arrow)
        const key = column.key
        cell.addEventListener('click', () => this.handlers.onSort(key))
      } else {
        cell.classList.add('static')
        cell.textContent = column.label
      }
      this.headRow.appendChild(cell)
    }
  }

  private sort: Snapshot['sort'] = { key: null, dir: 1 }

  private arrowFor(key: SortKey): string {
    if (this.sort.key !== key) return ''
    return this.sort.dir === 1 ? '▲' : '▼'
  }

  private visibleColumns(): Column[] {
    if (this.showSource) {
      const withSource = [...COLUMNS]
      withSource.splice(COLUMNS.length - 1, 0, {
        key: null,
        label: 'Source',
        className: 'col-source'
      })
      return withSource
    }
    return COLUMNS
  }

  update(snapshot: Snapshot): void {
    this.rows = snapshot.visible
    this.selection = snapshot.selection
    this.nearDuplicateIds = snapshot.nearDuplicateIds
    this.sort = snapshot.sort
    this.showSource = snapshot.contacts.some((contact) => contact.source)
    this.buildHead()
    this.renderRows()
  }

  private renderRows(): void {
    const total = this.rows.length
    const viewportHeight = this.scroller.clientHeight || 480
    const first = Math.max(0, Math.floor(this.scroller.scrollTop / ROW_HEIGHT) - OVERSCAN)
    const visibleCount = Math.ceil(viewportHeight / ROW_HEIGHT) + OVERSCAN * 2
    const last = Math.min(total, first + visibleCount)

    this.body.textContent = ''
    this.topSpacer.style.height = `${first * ROW_HEIGHT}px`
    this.bottomSpacer.style.height = `${Math.max(0, total - last) * ROW_HEIGHT}px`
    this.body.appendChild(this.topSpacer)
    for (let index = first; index < last; index++) {
      this.body.appendChild(this.buildRow(this.rows[index], index))
    }
    this.body.appendChild(this.bottomSpacer)
  }

  private buildRow(contact: AnnotatedContact, index: number): HTMLTableRowElement {
    const row = element('tr')
    if (this.selection.has(contact.id)) row.classList.add('selected')
    if (this.nearDuplicateIds.has(contact.id)) row.classList.add('near-dupe')

    const select = element('td', 'col-select')
    const checkbox = element('input') as HTMLInputElement
    checkbox.type = 'checkbox'
    checkbox.checked = this.selection.has(contact.id)
    checkbox.setAttribute('aria-label', `Sélectionner ${contact.email}`)
    checkbox.addEventListener('change', () => this.handlers.onToggleSelect(contact.id))
    select.appendChild(checkbox)
    row.appendChild(select)

    row.appendChild(element('td', 'col-index idx', String(index + 1)))
    row.appendChild(this.buildEditableCell(contact, 'name'))
    row.appendChild(this.buildEditableCell(contact, 'email'))
    row.appendChild(element('td', 'col-domain domain', contact.domain))
    row.appendChild(this.buildStatusCell(contact))
    if (this.showSource) {
      row.appendChild(element('td', 'col-source source', contact.source ?? ''))
    }

    const actions = element('td', 'col-actions')
    const remove = element('button', 'icon-btn', '×')
    remove.title = 'Retirer cette ligne'
    remove.setAttribute('aria-label', `Retirer ${contact.email}`)
    remove.addEventListener('click', () => this.handlers.onRemove(contact.id))
    actions.appendChild(remove)
    row.appendChild(actions)

    return row
  }

  private buildEditableCell(
    contact: AnnotatedContact,
    field: 'name' | 'email'
  ): HTMLTableCellElement {
    const isName = field === 'name'
    const cell = element('td', isName ? 'col-name name' : 'col-email email')
    const value = isName ? contact.name : contact.email

    if (this.editing && this.editing.id === contact.id && this.editing.field === field) {
      const input = element('input', 'cell-input') as HTMLInputElement
      input.type = 'text'
      input.value = value
      const commit = () => {
        this.editing = null
        const next = input.value.trim()
        if (next !== value) this.handlers.onEdit(contact.id, { [field]: next })
        else this.renderRows()
      }
      input.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') commit()
        else if (event.key === 'Escape') {
          this.editing = null
          this.renderRows()
        }
      })
      input.addEventListener('blur', commit)
      cell.appendChild(input)
      requestAnimationFrame(() => input.focus())
      return cell
    }

    if (isName && !value) {
      cell.classList.add('empty')
      cell.textContent = '— sans nom —'
    } else {
      cell.textContent = value
    }
    cell.title = 'Double-cliquer pour modifier'
    cell.addEventListener('dblclick', () => {
      this.editing = { id: contact.id, field }
      this.renderRows()
    })
    return cell
  }

  private buildStatusCell(contact: AnnotatedContact): HTMLTableCellElement {
    const cell = element('td', 'col-status')
    const dot = element('span', `dot dot-${contact.status}`)
    dot.title = STATUS_LABELS[contact.status]
    dot.setAttribute('aria-label', STATUS_LABELS[contact.status])
    cell.appendChild(dot)

    const typo = contact.issues.find((issue) => issue.type === 'domain-typo')
    if (typo?.suggestion) {
      const fix = element('button', 'fix-btn', `→ ${typo.suggestion}`)
      fix.title = `Remplacer le domaine par ${typo.suggestion}`
      fix.addEventListener('click', () => this.handlers.onFixDomain(contact.id))
      cell.appendChild(fix)
    }
    if (contact.issues.some((issue) => issue.type === 'role')) {
      const tag = element('span', 'mini-tag', 'générique')
      tag.title = 'Adresse de fonction, pas une personne'
      cell.appendChild(tag)
    }
    if (contact.issues.some((issue) => issue.type === 'tld-unknown')) {
      const tag = element('span', 'mini-tag', 'extension ?')
      tag.title = 'Extension de domaine absente de la liste connue'
      cell.appendChild(tag)
    }
    return cell
  }
}
