import type { AnnotatedContact, Contact, ContactStatus } from '../shared/types'
import { annotateAll, reannotate } from './core/annotate'
import { dedupeContacts } from './core/dedupe'
import { extractContacts } from './core/extract'
import { nameFromLocalPart, needsCaseNormalization, normalizeNameCase } from './core/names'
import { findNearDuplicates } from './core/near-dupes'

export type StatusFilter = 'all' | ContactStatus | 'role' | 'near-dupes'
export type SortKey = 'name' | 'email' | 'domain' | 'status'
export type SortState = { key: SortKey | null; dir: 1 | -1 }

export type Filters = {
  query: string
  domain: string
  status: StatusFilter
}

const STATUS_ORDER: Record<ContactStatus, number> = { invalid: 0, doubtful: 1, valid: 2 }

// Un collateur réutilisé est nettement plus rapide que localeCompare appelé
// des dizaines de milliers de fois lors d'un tri.
const collator = new Intl.Collator('fr', { sensitivity: 'base', numeric: true })

export type Snapshot = {
  contacts: AnnotatedContact[]
  visible: AnnotatedContact[]
  duplicatesRemoved: number
  selection: Set<number>
  nearDuplicateIds: Set<number>
  filters: Filters
  sort: SortState
  domains: Array<{ domain: string; count: number }>
  counts: Record<ContactStatus, number> & { role: number; total: number }
  warnings: string[]
}

/**
 * Etat de l'application. `pastedText` et `imported` sont les entrees brutes ;
 * `working` est la liste manipulee par l'interface. Reconstruire `working`
 * (extraction, import, bascule du dedoublonnage) ecarte les modifications
 * manuelles : c'est explicite et declenche seulement par une action de
 * l'utilisateur.
 */
class Store {
  private pastedText = ''
  private imported: Contact[] = []
  private working: AnnotatedContact[] = []
  private duplicatesRemoved = 0
  private dedupeEnabled = true
  private selection = new Set<number>()
  private nearDuplicateIds = new Set<number>()
  private warnings: string[] = []
  private filters: Filters = { query: '', domain: '', status: 'all' }
  private sort: SortState = { key: null, dir: 1 }
  private listeners = new Set<() => void>()

  subscribe(listener: () => void): void {
    this.listeners.add(listener)
  }

  private notify(): void {
    for (const listener of this.listeners) listener()
  }

  private rebuild(): void {
    const fromText = extractContacts(this.pastedText)
    const all = [...fromText, ...this.imported]
    if (this.dedupeEnabled) {
      const { contacts, duplicatesRemoved } = dedupeContacts(all)
      this.working = annotateAll(contacts)
      this.duplicatesRemoved = duplicatesRemoved
    } else {
      this.working = annotateAll(all)
      this.duplicatesRemoved = 0
    }
    this.selection = new Set()
    this.refreshNearDuplicates()
  }

  private refreshNearDuplicates(): void {
    this.nearDuplicateIds = new Set()
    for (const group of findNearDuplicates(this.working)) {
      for (const id of group.ids) this.nearDuplicateIds.add(id)
    }
  }

  setPastedText(text: string): void {
    this.pastedText = text
  }

  extract(): void {
    this.rebuild()
    this.notify()
  }

  addImported(contacts: Contact[], warnings: string[] = []): void {
    this.imported = [...this.imported, ...contacts]
    this.warnings = warnings
    this.rebuild()
    this.notify()
  }

  /**
   * Réinstalle un résultat existant (session restaurée, entrée d'historique)
   * sans repasser par l'extraction : le texte source est conservé tel quel.
   */
  hydrate(text: string, contacts: Contact[]): void {
    this.pastedText = text
    this.imported = []
    this.working = annotateAll(contacts)
    this.duplicatesRemoved = 0
    this.selection = new Set()
    this.warnings = []
    this.refreshNearDuplicates()
    this.notify()
  }

  /** Contacts bruts, pour la sauvegarde de session et l'historique. */
  rawContacts(): Contact[] {
    return this.working.map(({ name, email }) => ({ name, email }))
  }

  sourceText(): string {
    return this.pastedText
  }

  clearAll(): void {
    this.pastedText = ''
    this.imported = []
    this.working = []
    this.duplicatesRemoved = 0
    this.selection = new Set()
    this.nearDuplicateIds = new Set()
    this.warnings = []
    this.filters = { query: '', domain: '', status: 'all' }
    this.sort = { key: null, dir: 1 }
    this.notify()
  }

  setDedupe(enabled: boolean): void {
    this.dedupeEnabled = enabled
    this.rebuild()
    this.notify()
  }

  setFilter(patch: Partial<Filters>): void {
    this.filters = { ...this.filters, ...patch }
    this.notify()
  }

  toggleSort(key: SortKey): void {
    this.sort = this.sort.key === key ? { key, dir: this.sort.dir === 1 ? -1 : 1 } : { key, dir: 1 }
    this.notify()
  }

  toggleSelection(id: number): void {
    if (this.selection.has(id)) this.selection.delete(id)
    else this.selection.add(id)
    this.notify()
  }

  setSelectionForVisible(selected: boolean): void {
    for (const contact of this.visibleContacts()) {
      if (selected) this.selection.add(contact.id)
      else this.selection.delete(contact.id)
    }
    this.notify()
  }

  update(id: number, patch: Partial<Pick<AnnotatedContact, 'name' | 'email'>>): void {
    this.working = this.working.map((contact) =>
      contact.id === id ? reannotate({ ...contact, ...patch }) : contact
    )
    this.refreshNearDuplicates()
    this.notify()
  }

  remove(id: number): void {
    this.working = this.working.filter((contact) => contact.id !== id)
    this.selection.delete(id)
    this.refreshNearDuplicates()
    this.notify()
  }

  /** Applique une correction de domaine proposee. */
  applyTypoFix(id: number): void {
    const contact = this.working.find((candidate) => candidate.id === id)
    const suggestion = contact?.issues.find((issue) => issue.type === 'domain-typo')?.suggestion
    if (!contact || !suggestion) return
    const local = contact.email.slice(0, contact.email.lastIndexOf('@'))
    this.update(id, { email: `${local}@${suggestion}` })
  }

  /** Corrige d'un coup toutes les fautes de domaine proposees. */
  applyAllTypoFixes(): number {
    const targets = this.working.filter((contact) =>
      contact.issues.some((issue) => issue.type === 'domain-typo')
    )
    for (const contact of targets) this.applyTypoFix(contact.id)
    return targets.length
  }

  /** Normalise la casse des noms tout en capitales ou tout en minuscules. */
  normalizeNames(): number {
    let changed = 0
    this.working = this.working.map((contact) => {
      if (!contact.name || !needsCaseNormalization(contact.name)) return contact
      changed++
      return reannotate({ ...contact, name: normalizeNameCase(contact.name) })
    })
    if (changed > 0) this.notify()
    return changed
  }

  /** Deduit les noms absents depuis la partie locale de l'adresse. */
  fillMissingNames(): number {
    let changed = 0
    this.working = this.working.map((contact) => {
      if (contact.name) return contact
      const deduced = nameFromLocalPart(contact.email)
      if (!deduced) return contact
      changed++
      return reannotate({ ...contact, name: deduced })
    })
    if (changed > 0) this.notify()
    return changed
  }

  private matchesFilters(contact: AnnotatedContact): boolean {
    const { query, domain, status } = this.filters
    if (domain && contact.domain !== domain) return false
    if (status === 'role') {
      if (!contact.issues.some((issue) => issue.type === 'role')) return false
    } else if (status === 'near-dupes') {
      if (!this.nearDuplicateIds.has(contact.id)) return false
    } else if (status !== 'all' && contact.status !== status) return false

    if (query) {
      const needle = query.toLowerCase()
      const haystack = `${contact.name} ${contact.email} ${contact.source ?? ''}`.toLowerCase()
      if (!haystack.includes(needle)) return false
    }
    return true
  }

  visibleContacts(): AnnotatedContact[] {
    const filtered = this.working.filter((contact) => this.matchesFilters(contact))
    const { key, dir } = this.sort
    if (!key) return filtered
    return filtered.sort((a, b) => {
      if (key === 'status') return (STATUS_ORDER[a.status] - STATUS_ORDER[b.status]) * dir
      return collator.compare(a[key], b[key]) * dir
    })
  }

  /** Contacts vises par un export ou une copie : la selection, sinon le visible. */
  targetContacts(): AnnotatedContact[] {
    const visible = this.visibleContacts()
    if (this.selection.size === 0) return visible
    return visible.filter((contact) => this.selection.has(contact.id))
  }

  snapshot(): Snapshot {
    const counts = { valid: 0, doubtful: 0, invalid: 0, role: 0, total: this.working.length }
    const domainCounts = new Map<string, number>()
    for (const contact of this.working) {
      counts[contact.status]++
      if (contact.issues.some((issue) => issue.type === 'role')) counts.role++
      domainCounts.set(contact.domain, (domainCounts.get(contact.domain) ?? 0) + 1)
    }
    return {
      contacts: this.working,
      visible: this.visibleContacts(),
      duplicatesRemoved: this.duplicatesRemoved,
      selection: this.selection,
      nearDuplicateIds: this.nearDuplicateIds,
      filters: this.filters,
      sort: this.sort,
      domains: [...domainCounts.entries()]
        .map(([domain, count]) => ({ domain, count }))
        .sort((a, b) => b.count - a.count || collator.compare(a.domain, b.domain)),
      counts,
      warnings: this.warnings
    }
  }

  typoCount(): number {
    return this.working.filter((contact) =>
      contact.issues.some((issue) => issue.type === 'domain-typo')
    ).length
  }

  missingNameCount(): number {
    return this.working.filter((contact) => !contact.name && nameFromLocalPart(contact.email))
      .length
  }

  caseIssueCount(): number {
    return this.working.filter((contact) => contact.name && needsCaseNormalization(contact.name))
      .length
  }
}

export const store = new Store()
