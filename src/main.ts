import type { AnnotatedContact, Command, ExportColumn, ExportFormat } from './core/types'
import { EXAMPLE } from './core/example'
import { parseHtml } from './core/parsers/html'
import { extractContacts } from './core/extract'
import { COLUMN_LABELS, DEFAULT_COLUMNS, toCsv, toEmailList, toTsv } from './core/serialize'
import { exportContacts } from './export'
import { importFiles } from './import'
import { store, type StatusFilter } from './state'
import { ContactsTable } from './ui/table'
import { renderHistory } from './ui/history'
import { showToast } from './ui/toast'
import { localStore } from './local-store'
import { clearSession, flushSessionOnUnload, scheduleSessionSave } from './session'
import { installShortcuts } from './shortcuts'
import { installMenu } from './ui/menu'
import { applyTheme } from './theme'
import { pickFiles, readFiles } from './platform/pick-files'
import {
  canInstall,
  promptInstall,
  registerServiceWorker,
  watchInstallability
} from './platform/app-install'
import type { HistoryEntry } from './core/history'
import type { ThemeChoice } from './core/preferences'

const el = <T extends HTMLElement>(id: string): T => {
  const node = document.getElementById(id)
  if (!node) throw new Error(`Element #${id} absent du document`)
  return node as T
}

const input = el<HTMLTextAreaElement>('input')
const extractBtn = el<HTMLButtonElement>('extractBtn')
const openBtn = el<HTMLButtonElement>('openBtn')
const clearBtn = el<HTMLButtonElement>('clearBtn')
const exampleBtn = el<HTMLButtonElement>('exampleBtn')
const dedupeBox = el<HTMLInputElement>('dedupe')
const autoBox = el<HTMLInputElement>('autoExtract')
const resultArea = el<HTMLDivElement>('resultArea')
const countTotal = el<HTMLSpanElement>('countTotal')
const countDup = el<HTMLSpanElement>('countDup')
const dupBadge = el<HTMLSpanElement>('dupBadge')
const countSel = el<HTMLSpanElement>('countSel')
const selBadge = el<HTMLSpanElement>('selBadge')
const copyMenuBtn = el<HTMLButtonElement>('copyMenuBtn')
const exportBtn = el<HTMLButtonElement>('exportBtn')
const search = el<HTMLInputElement>('search')
const domainFilter = el<HTMLSelectElement>('domainFilter')
const statusChips = el<HTMLDivElement>('statusChips')
const bulkActions = el<HTMLDivElement>('bulkActions')
const notice = el<HTMLDivElement>('notice')
const progress = el<HTMLDivElement>('progress')
const progressLabel = el<HTMLSpanElement>('progressLabel')
const exportPanel = el<HTMLDivElement>('exportPanel')
const exportScope = el<HTMLParagraphElement>('exportScope')
const separatorGroup = el<HTMLFieldSetElement>('separatorGroup')
const columnsGroup = el<HTMLFieldSetElement>('columnsGroup')
const copyPanel = el<HTMLDivElement>('copyPanel')
const copyScope = el<HTMLParagraphElement>('copyScope')
const prefsPanel = el<HTMLDivElement>('prefsPanel')
const prefRestore = el<HTMLInputElement>('prefRestore')
const historyPanel = el<HTMLDivElement>('historyPanel')
const historyList = el<HTMLDivElement>('historyList')
const aboutPanel = el<HTMLDivElement>('aboutPanel')
const aboutVersion = el<HTMLParagraphElement>('aboutVersion')
const menuBtn = el<HTMLButtonElement>('menuBtn')
const menuPanel = el<HTMLDivElement>('menuPanel')
const dropOverlay = el<HTMLDivElement>('dropOverlay')
const toast = el<HTMLDivElement>('toast')

const EMPTY_STATE_HTML =
  '<div class="empty-state"><span class="glyph">&#9993;&#65038;</span>' +
  "Aucun contact extrait pour l'instant.</div>"

const table = new ContactsTable({
  onSort: (key) => store.toggleSort(key),
  onToggleSelect: (id) => store.toggleSelection(id),
  onToggleAll: (selected) => store.setSelectionForVisible(selected),
  onEdit: (id, patch) => store.update(id, patch),
  onRemove: (id) => store.remove(id),
  onFixDomain: (id) => {
    store.applyTypoFix(id)
    showToast(toast, 'Domaine corrigé')
  }
})

const STATUS_FILTERS: Array<{ value: StatusFilter; label: string }> = [
  { value: 'all', label: 'Tous' },
  { value: 'valid', label: 'Valides' },
  { value: 'doubtful', label: 'À vérifier' },
  { value: 'invalid', label: 'Invalides' },
  { value: 'role', label: 'Génériques' },
  { value: 'near-dupes', label: 'Doublons proches' }
]

function renderChips(active: StatusFilter, counts: Record<string, number>): void {
  statusChips.textContent = ''
  for (const filter of STATUS_FILTERS) {
    const count =
      filter.value === 'all'
        ? counts.total
        : filter.value === 'near-dupes'
          ? counts.nearDupes
          : counts[filter.value]
    const chip = document.createElement('button')
    chip.className = active === filter.value ? 'chip active' : 'chip'
    chip.textContent = count === undefined ? filter.label : `${filter.label} ${count}`
    chip.setAttribute('aria-pressed', String(active === filter.value))
    chip.addEventListener('click', () => store.setFilter({ status: filter.value }))
    statusChips.appendChild(chip)
  }
}

function renderDomains(domains: Array<{ domain: string; count: number }>, active: string): void {
  const previous = domainFilter.value
  domainFilter.textContent = ''
  const all = document.createElement('option')
  all.value = ''
  all.textContent = 'Tous les domaines'
  domainFilter.appendChild(all)
  for (const entry of domains) {
    const option = document.createElement('option')
    option.value = entry.domain
    option.textContent = `${entry.domain} (${entry.count})`
    domainFilter.appendChild(option)
  }
  domainFilter.value = domains.some((entry) => entry.domain === active)
    ? active
    : previous && domains.some((entry) => entry.domain === previous)
      ? previous
      : ''
}

function renderBulkActions(): void {
  bulkActions.textContent = ''
  const buttons: Array<{ label: string; run: () => void }> = []

  const typos = store.typoCount()
  if (typos > 0) {
    buttons.push({
      label: `Corriger ${typos} domaine${typos > 1 ? 's' : ''} douteux`,
      run: () => {
        const fixed = store.applyAllTypoFixes()
        showToast(toast, `${fixed} domaine(s) corrigé(s)`)
      }
    })
  }

  const caseIssues = store.caseIssueCount()
  if (caseIssues > 0) {
    buttons.push({
      label: `Normaliser la casse de ${caseIssues} nom${caseIssues > 1 ? 's' : ''}`,
      run: () => {
        const changed = store.normalizeNames()
        showToast(toast, `${changed} nom(s) normalisé(s)`)
      }
    })
  }

  const missing = store.missingNameCount()
  if (missing > 0) {
    buttons.push({
      label: `Déduire ${missing} nom${missing > 1 ? 's' : ''} manquant${missing > 1 ? 's' : ''}`,
      run: () => {
        const changed = store.fillMissingNames()
        showToast(toast, `${changed} nom(s) déduit(s) de l'adresse`)
      }
    })
  }

  for (const entry of buttons) {
    const button = document.createElement('button')
    button.textContent = entry.label
    button.addEventListener('click', entry.run)
    bulkActions.appendChild(button)
  }
  bulkActions.classList.toggle('is-hidden', buttons.length === 0)
}

function render(): void {
  const snapshot = store.snapshot()
  const hasContacts = snapshot.contacts.length > 0

  countTotal.textContent = String(snapshot.counts.total)
  countDup.textContent = String(snapshot.duplicatesRemoved)
  dupBadge.classList.toggle('is-hidden', snapshot.duplicatesRemoved === 0)
  countSel.textContent = String(snapshot.selection.size)
  selBadge.classList.toggle('is-hidden', snapshot.selection.size === 0)

  copyMenuBtn.disabled = !hasContacts
  exportBtn.disabled = !hasContacts

  renderChips(snapshot.filters.status, {
    ...snapshot.counts,
    nearDupes: snapshot.nearDuplicateIds.size
  })
  renderDomains(snapshot.domains, snapshot.filters.domain)
  renderBulkActions()

  if (snapshot.warnings.length > 0) {
    notice.textContent = snapshot.warnings.join('\n')
    notice.classList.remove('is-hidden')
    notice.classList.add('warn')
  } else {
    notice.classList.add('is-hidden')
  }

  if (!hasContacts) {
    resultArea.innerHTML = EMPTY_STATE_HTML
    return
  }
  if (!resultArea.querySelector('.table-wrap')) {
    resultArea.textContent = ''
    resultArea.appendChild(table.rootElement())
  }
  table.update(snapshot)
}

store.subscribe(render)

/* --- Actions principales --------------------------------------------------- */

function runExtraction(): void {
  store.setPastedText(input.value)
  store.extract()
  void recordHistory('texte collé')
}

function clearAll(): void {
  input.value = ''
  clearSession()
  store.clearAll()
  search.value = ''
  input.focus()
}

function loadExample(): void {
  input.value = EXAMPLE
  runExtraction()
}

async function ingest(files: Array<{ name: string; bytes: Uint8Array }>): Promise<void> {
  if (files.length === 0) return
  const showProgress = files.length > 4
  if (showProgress) progress.classList.remove('is-hidden')

  const summary = await importFiles(files, ({ done, total, current }) => {
    if (!showProgress) return
    progressLabel.textContent = current
      ? `Analyse ${done + 1}/${total} : ${current}`
      : `${total} fichier(s) analysé(s)`
  })

  progress.classList.add('is-hidden')
  store.setPastedText(input.value)
  store.addImported(summary.contacts, summary.warnings)
  const label =
    summary.fileCount > 1 ? `${summary.fileCount} fichiers` : summary.fileCount + ' fichier'
  showToast(toast, `${label} : ${summary.contacts.length} contact(s) ajouté(s)`)
}

/** Signale les fichiers refusés (trop volumineux, illisibles) sans bloquer le reste. */
function reportFileErrors(errors: string[]): void {
  if (errors.length === 0) return
  notice.textContent = errors.join('\n')
  notice.classList.remove('is-hidden')
  notice.classList.add('warn')
}

async function openFiles(): Promise<void> {
  const result = await pickFiles()
  if (result.files.length === 0 && result.errors.length === 0) return
  reportFileErrors(result.errors)
  await ingest(result.files)
}

/* --- Panneaux -------------------------------------------------------------- */

const selectedFormat = (): ExportFormat => {
  const checked = exportPanel.querySelector<HTMLInputElement>('input[name="format"]:checked')
  return (checked?.value as ExportFormat) ?? 'csv'
}

const selectedSeparator = (): ',' | ';' => {
  const checked = exportPanel.querySelector<HTMLInputElement>('input[name="separator"]:checked')
  return checked?.value === ',' ? ',' : ';'
}

const selectedColumns = (): ExportColumn[] =>
  Array.from(columnsGroup.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'))
    .filter((box) => box.checked)
    .map((box) => box.value as ExportColumn)

function buildColumnChoices(): void {
  const legend = document.createElement('legend')
  legend.textContent = 'Colonnes'
  columnsGroup.textContent = ''
  columnsGroup.appendChild(legend)
  for (const column of DEFAULT_COLUMNS) {
    const label = document.createElement('label')
    label.className = 'option'
    const box = document.createElement('input')
    box.type = 'checkbox'
    box.value = column
    box.checked = true
    label.append(box, document.createTextNode(' ' + COLUMN_LABELS[column]))
    columnsGroup.appendChild(label)
  }
}

function describeScope(): string {
  const selection = store.snapshot().selection.size
  const target = store.targetContacts().length
  return selection > 0
    ? `${target} contact(s) sélectionné(s).`
    : `${target} contact(s) actuellement affiché(s).`
}

function syncExportPanel(): void {
  const format = selectedFormat()
  separatorGroup.classList.toggle('is-hidden', format !== 'csv')
  // Le vCard a une structure fixe : le choix des colonnes n'a pas de sens.
  columnsGroup.classList.toggle('is-hidden', format === 'vcf')
  exportScope.textContent = describeScope()
}

function openExportPanel(): void {
  syncExportPanel()
  openPanel(exportPanel)
}

function openCopyPanel(): void {
  copyScope.textContent = describeScope()
  openPanel(copyPanel)
}

async function copyToClipboard(text: string, message: string): Promise<void> {
  if (!text) {
    showToast(toast, 'Rien à copier')
    return
  }
  try {
    await navigator.clipboard.writeText(text)
    showToast(toast, message)
  } catch {
    showToast(toast, 'Impossible de copier automatiquement')
  }
}

const targets = (): AnnotatedContact[] => store.targetContacts()

async function runExport(): Promise<void> {
  const contacts = targets()
  if (contacts.length === 0) {
    showToast(toast, 'Aucun contact à exporter')
    return
  }
  const result = await exportContacts(contacts, {
    format: selectedFormat(),
    columns: selectedColumns(),
    separator: selectedSeparator()
  })
  if (result.ok) {
    lastFormat = selectedFormat()
    exportPanel.classList.add('is-hidden')
    showToast(toast, `${contacts.length} contact(s) enregistré(s)`)
  } else if (!result.canceled) {
    showToast(toast, `Échec de l'enregistrement : ${result.error}`)
  }
}

/* --- Branchements ---------------------------------------------------------- */

extractBtn.addEventListener('click', runExtraction)
clearBtn.addEventListener('click', clearAll)
exampleBtn.addEventListener('click', loadExample)
openBtn.addEventListener('click', () => void openFiles())
exportBtn.addEventListener('click', openExportPanel)
copyMenuBtn.addEventListener('click', openCopyPanel)
el<HTMLButtonElement>('exportCancel').addEventListener('click', () =>
  exportPanel.classList.add('is-hidden')
)
el<HTMLButtonElement>('exportConfirm').addEventListener('click', () => void runExport())
exportPanel.addEventListener('change', syncExportPanel)
el<HTMLButtonElement>('copyCancel').addEventListener('click', () =>
  copyPanel.classList.add('is-hidden')
)

el<HTMLButtonElement>('copyEmailsComma').addEventListener('click', () => {
  void copyToClipboard(toEmailList(targets(), ', '), 'Adresses copiées (virgules)')
})
el<HTMLButtonElement>('copyEmailsSemicolon').addEventListener('click', () => {
  void copyToClipboard(toEmailList(targets(), '; '), 'Adresses copiées (points-virgules)')
})
el<HTMLButtonElement>('copyTable').addEventListener('click', () => {
  void copyToClipboard(toTsv(targets(), DEFAULT_COLUMNS), 'Tableau copié')
})
el<HTMLButtonElement>('copyCsv').addEventListener('click', () => {
  void copyToClipboard(toCsv(targets(), { columns: DEFAULT_COLUMNS, separator: ';' }), 'CSV copié')
})

dedupeBox.addEventListener('change', () => {
  store.setPastedText(input.value)
  store.setDedupe(dedupeBox.checked)
})
autoBox.addEventListener('change', () => {
  if (autoBox.checked) runExtraction()
})
input.addEventListener('input', () => {
  store.setPastedText(input.value)
  if (autoBox.checked) runExtraction()
})

search.addEventListener('input', () => store.setFilter({ query: search.value }))
domainFilter.addEventListener('change', () => store.setFilter({ domain: domainFilter.value }))

/**
 * Collage depuis Outlook ou Gmail : quand le texte brut ne contient aucune
 * adresse mais que la version HTML en porte (liens `mailto:`), on récupère
 * celles-ci. Sans cette passe, un collage de liste rendue arrive vide.
 */
input.addEventListener('paste', (event) => {
  const html = event.clipboardData?.getData('text/html')
  const text = event.clipboardData?.getData('text/plain') ?? ''
  if (!html) return
  if (extractContacts(text).length > 0) return
  const fromHtml = parseHtml(html)
  if (fromHtml.length === 0) return
  event.preventDefault()
  input.value = text
  store.setPastedText(text)
  store.addImported(
    fromHtml.map((contact) => ({ ...contact, source: 'presse-papiers (HTML)' })),
    []
  )
  showToast(toast, `${fromHtml.length} contact(s) récupéré(s) depuis le HTML collé`)
})

/* --- Glisser-déposer ------------------------------------------------------- */

let dragDepth = 0

const isFileDrag = (event: DragEvent): boolean =>
  Array.from(event.dataTransfer?.types ?? []).includes('Files')

window.addEventListener('dragenter', (event) => {
  if (!isFileDrag(event)) return
  event.preventDefault()
  dragDepth++
  dropOverlay.classList.add('visible')
})

window.addEventListener('dragover', (event) => {
  if (isFileDrag(event)) event.preventDefault()
})

window.addEventListener('dragleave', (event) => {
  if (!isFileDrag(event)) return
  dragDepth = Math.max(0, dragDepth - 1)
  if (dragDepth === 0) dropOverlay.classList.remove('visible')
})

window.addEventListener('drop', (event) => {
  if (!isFileDrag(event)) return
  event.preventDefault()
  dragDepth = 0
  dropOverlay.classList.remove('visible')
  const dropped = event.dataTransfer?.files
  if (!dropped || dropped.length === 0) return
  void readFiles(dropped).then((result) => {
    reportFileErrors(result.errors)
    return ingest(result.files)
  })
})

const PANELS = [exportPanel, copyPanel, prefsPanel, historyPanel, aboutPanel]

/** Ouvre un panneau en refermant les autres, comme le faisait une fenêtre modale. */
function openPanel(panel: HTMLDivElement): void {
  for (const other of PANELS) other.classList.toggle('is-hidden', other !== panel)
}

function closePanels(): void {
  for (const panel of PANELS) panel.classList.add('is-hidden')
}

/* --- Commandes : menu de la page et raccourcis ----------------------------- */

const COMMAND_HANDLERS: Record<Command, () => void> = {
  extract: runExtraction,
  clear: clearAll,
  example: loadExample,
  open: () => void openFiles(),
  'export-csv': () => {
    openExportPanel()
    const csv = exportPanel.querySelector<HTMLInputElement>('input[value="csv"]')
    if (csv) csv.checked = true
    syncExportPanel()
  },
  'export-xlsx': () => {
    openExportPanel()
    const xlsx = exportPanel.querySelector<HTMLInputElement>('input[value="xlsx"]')
    if (xlsx) xlsx.checked = true
    syncExportPanel()
  },
  'export-vcf': () => {
    openExportPanel()
    const vcf = exportPanel.querySelector<HTMLInputElement>('input[value="vcf"]')
    if (vcf) vcf.checked = true
    syncExportPanel()
  },
  'copy-table': () => {
    void copyToClipboard(toTsv(targets(), DEFAULT_COLUMNS), 'Tableau copié')
  },
  'copy-csv': () => {
    void copyToClipboard(
      toCsv(targets(), { columns: DEFAULT_COLUMNS, separator: ';' }),
      'CSV copié'
    )
  },
  'copy-emails': () => {
    void copyToClipboard(toEmailList(targets(), ', '), 'Adresses copiées')
  },
  'focus-search': () => search.focus(),
  'export-last': () => {
    // Cmd/Ctrl+S : on réutilise le dernier format sans rouvrir le panneau.
    const radio = exportPanel.querySelector<HTMLInputElement>(`input[value="${lastFormat}"]`)
    if (radio) radio.checked = true
    void runExport()
  },
  preferences: () => openPanel(prefsPanel),
  history: () => {
    void refreshHistory()
    openPanel(historyPanel)
  },
  about: () => openPanel(aboutPanel),
  install: () => {
    void promptInstall().then((accepted) => {
      if (accepted) showToast(toast, 'Application installée')
    })
  }
}

const run = (command: Command): void => COMMAND_HANDLERS[command]()

installShortcuts(run)

const menu = installMenu({
  button: menuBtn,
  panel: menuPanel,
  run,
  // Rien à exporter ni à copier tant qu'aucun contact n'a été extrait.
  isDisabled: (command) =>
    store.snapshot().contacts.length === 0 &&
    (command.startsWith('export-') || command.startsWith('copy-')),
  isHidden: (command) => command === 'install' && !canInstall()
})

document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return
  closePanels()
  menu.close()
})

buildColumnChoices()
render()
input.focus()

/* --- Préférences, session et historique ------------------------------------ */

/** Format retenu par « Exporter (dernier format) », Cmd/Ctrl+S. */
let lastFormat: ExportFormat = 'csv'

function applyPreferencesToUi(): void {
  const prefs = localStore.preferences
  applyTheme(prefs.theme)
  dedupeBox.checked = prefs.dedupe
  autoBox.checked = prefs.autoExtract
  prefRestore.checked = prefs.restoreSession

  const theme = prefsPanel.querySelector<HTMLInputElement>(
    `input[name="theme"][value="${prefs.theme}"]`
  )
  if (theme) theme.checked = true
  const separator = prefsPanel.querySelector<HTMLInputElement>(
    `input[name="prefSeparator"][value="${prefs.csvSeparator}"]`
  )
  if (separator) separator.checked = true

  const exportSeparator = exportPanel.querySelector<HTMLInputElement>(
    `input[name="separator"][value="${prefs.csvSeparator}"]`
  )
  if (exportSeparator) exportSeparator.checked = true

  for (const box of columnsGroup.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')) {
    box.checked = prefs.exportColumns.includes(box.value as ExportColumn)
  }
}

async function refreshHistory(): Promise<void> {
  const entries = await localStore.getHistory()
  renderHistory(historyList, entries, {
    onReload: (entry: HistoryEntry) => {
      store.hydrate(store.sourceText(), entry.contacts)
      historyPanel.classList.add('is-hidden')
      showToast(toast, `${entry.contacts.length} contact(s) rechargé(s)`)
    },
    onRemove: (id: string) => {
      void localStore.removeHistory(id).then(() => refreshHistory())
    }
  })
}

/** Enregistre une extraction dans l'historique, si elle a donné quelque chose. */
async function recordHistory(label: string): Promise<void> {
  const contacts = store.rawContacts()
  if (contacts.length === 0) return
  await localStore.addHistory({
    id: crypto.randomUUID(),
    date: new Date().toISOString(),
    label,
    contacts
  })
}

function persistSession(): void {
  scheduleSessionSave(input.value, store.rawContacts())
}

async function restoreSession(): Promise<void> {
  const session = await localStore.getSession()
  if (!session) return
  input.value = session.text
  store.hydrate(session.text, session.contacts)
  if (session.contacts.length > 0) {
    showToast(toast, `Session restaurée : ${session.contacts.length} contact(s)`)
  }
}

/* --- Branchements des panneaux --------------------------------------------- */

el<HTMLButtonElement>('prefsClose').addEventListener('click', () =>
  prefsPanel.classList.add('is-hidden')
)
el<HTMLButtonElement>('historyClose').addEventListener('click', () =>
  historyPanel.classList.add('is-hidden')
)
el<HTMLButtonElement>('aboutClose').addEventListener('click', () =>
  aboutPanel.classList.add('is-hidden')
)
el<HTMLButtonElement>('historyClear').addEventListener('click', () => {
  void localStore.clearHistory().then(() => {
    void refreshHistory()
    showToast(toast, 'Historique vidé')
  })
})

/**
 * Efface tout ce que le site a écrit sur cet appareil. L'historique et la session
 * contiennent des adresses email : cette sortie est obligatoire (§5.3 de CLAUDE.md),
 * et remplace le « Ouvrir le dossier des données » de la version de bureau.
 */
el<HTMLButtonElement>('prefsClearData').addEventListener('click', () => {
  void localStore.clearEverything().then(() => {
    void refreshHistory()
    applyPreferencesToUi()
    showToast(toast, 'Données locales effacées')
  })
})

prefsPanel.addEventListener('change', () => {
  const theme = prefsPanel.querySelector<HTMLInputElement>('input[name="theme"]:checked')
  const separator = prefsPanel.querySelector<HTMLInputElement>(
    'input[name="prefSeparator"]:checked'
  )
  localStore.setPreferences({
    theme: (theme?.value as ThemeChoice) ?? 'system',
    csvSeparator: separator?.value === ',' ? ',' : ';',
    restoreSession: prefRestore.checked
  })
  applyPreferencesToUi()
  if (!prefRestore.checked) clearSession()
})

// Les options de la colonne de gauche et de l'export sont mémorisées.
dedupeBox.addEventListener('change', () => localStore.setPreferences({ dedupe: dedupeBox.checked }))
autoBox.addEventListener('change', () =>
  localStore.setPreferences({ autoExtract: autoBox.checked })
)
exportPanel.addEventListener('change', () => {
  localStore.setPreferences({
    csvSeparator: selectedSeparator(),
    exportColumns: selectedColumns()
  })
})

store.subscribe(persistSession)
flushSessionOnUnload(() => ({ text: input.value, contacts: store.rawContacts() }))

/* --- Démarrage ------------------------------------------------------------- */

aboutVersion.textContent = `Version ${__APP_VERSION__}`
registerServiceWorker()
watchInstallability(() => {
  // Le menu relit `canInstall()` à chaque ouverture ; rien d'autre à faire.
})

void (async () => {
  applyPreferencesToUi()
  store.setDedupe(dedupeBox.checked)
  await restoreSession()
  await refreshHistory()
})()
