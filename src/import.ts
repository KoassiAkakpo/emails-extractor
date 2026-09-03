import type { Contact, ImportedFile } from './core/types'
import { isSupported, parseFile } from './core/parsers'

export type ImportProgress = { done: number; total: number; current: string }

export type ImportSummary = {
  contacts: Contact[]
  warnings: string[]
  fileCount: number
}

/** Cède la main au navigateur pour qu'il puisse repeindre entre deux fichiers. */
const yieldToUi = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))

/**
 * Analyse une série de fichiers en signalant la progression. Le traitement rend
 * la main entre chaque fichier : l'interface reste réactive même sur un lot
 * volumineux (§2.2 de FEATURE.md). La lecture des octets, elle, appartient à
 * `platform/pick-files`.
 */
export async function importFiles(
  files: ImportedFile[],
  onProgress?: (progress: ImportProgress) => void
): Promise<ImportSummary> {
  const contacts: Contact[] = []
  const warnings: string[] = []
  let done = 0

  for (const file of files) {
    onProgress?.({ done, total: files.length, current: file.name })
    const outcome = parseFile(file)
    contacts.push(...outcome.contacts)
    if (outcome.warning) warnings.push(outcome.warning)
    done++
    if (files.length > 1) await yieldToUi()
  }

  onProgress?.({ done, total: files.length, current: '' })
  return { contacts, warnings, fileCount: files.length }
}

/** Vrai si au moins un fichier de la liste est exploitable. */
export const hasSupportedFile = (names: string[]): boolean => names.some(isSupported)
