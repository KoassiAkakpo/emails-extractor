import { dialog, type BrowserWindow } from 'electron'
import { readFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import type { ImportedFile } from '../shared/types'
import { writeExport } from './write-file'

/** Extensions proposées dans le dialogue d'ouverture (§2.1 de FEATURE.md). */
const IMPORT_FILTERS = [
  {
    name: 'Tous les formats reconnus',
    extensions: ['txt', 'md', 'csv', 'tsv', 'eml', 'msg', 'html', 'htm', 'vcf']
  },
  { name: 'Texte', extensions: ['txt', 'md', 'log'] },
  { name: 'Emails', extensions: ['eml', 'msg'] },
  { name: 'Tableurs', extensions: ['csv', 'tsv'] },
  { name: 'Pages web', extensions: ['html', 'htm'] },
  { name: 'Contacts', extensions: ['vcf', 'vcard'] }
]

const MAX_BYTES = 64 * 1024 * 1024

export type ReadResult = {
  files: ImportedFile[]
  errors: string[]
}

/** Lit une liste de chemins en octets bruts ; le décodage a lieu côté renderer. */
export async function readPaths(paths: string[]): Promise<ReadResult> {
  const files: ImportedFile[] = []
  const errors: string[] = []
  for (const path of paths) {
    try {
      const buffer = await readFile(path)
      if (buffer.byteLength > MAX_BYTES) {
        errors.push(`${basename(path)} : fichier trop volumineux (plus de 64 Mo).`)
        continue
      }
      files.push({ name: basename(path), bytes: new Uint8Array(buffer) })
    } catch (error) {
      errors.push(`${basename(path)} : lecture impossible (${(error as Error).message}).`)
    }
  }
  return { files, errors }
}

export async function openFiles(window: BrowserWindow): Promise<ReadResult> {
  const result = await dialog.showOpenDialog(window, {
    title: 'Ouvrir des fichiers de contacts',
    properties: ['openFile', 'multiSelections'],
    filters: IMPORT_FILTERS
  })
  if (result.canceled || result.filePaths.length === 0) return { files: [], errors: [] }
  return readPaths(result.filePaths)
}

export type WriteRequest = {
  defaultName: string
  filters: Array<{ name: string; extensions: string[] }>
  /** Texte à écrire, ou octets déjà prêts (XLSX). */
  text?: string
  bytes?: Uint8Array
  /** Ajoute le BOM UTF-8 : indispensable pour qu'Excel FR lise les accents. */
  bom?: boolean
  /** Convertit les fins de ligne en CRLF sur Windows. */
  platformEol?: boolean
  defaultDirectory?: string
}

export type WriteOutcome =
  | { ok: true; path: string }
  | { ok: false; canceled: true }
  | { ok: false; canceled: false; error: string }

/** Ouvre un dialogue d'enregistrement puis écrit le fichier. */
export async function saveFile(
  window: BrowserWindow,
  request: WriteRequest
): Promise<WriteOutcome> {
  const result = await dialog.showSaveDialog(window, {
    title: 'Enregistrer les contacts',
    defaultPath: request.defaultDirectory
      ? join(request.defaultDirectory, request.defaultName)
      : request.defaultName,
    filters: request.filters
  })
  if (result.canceled || !result.filePath) return { ok: false, canceled: true }

  try {
    await writeExport(result.filePath, {
      text: request.text,
      bytes: request.bytes,
      conventions: { bom: request.bom },
      platformEol: request.platformEol
    })
    return { ok: true, path: result.filePath }
  } catch (error) {
    return { ok: false, canceled: false, error: (error as Error).message }
  }
}
