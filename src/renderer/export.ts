import type { AnnotatedContact, ExportColumn, ExportFormat, SaveResult } from '../shared/types'
import { toCsv, toVcf } from './core/serialize'
import { buildXlsx } from './core/xlsx'

export type ExportOptions = {
  format: ExportFormat
  columns: ExportColumn[]
  separator: ',' | ';'
}

const stamp = (date: Date): string =>
  [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0')
  ].join('-')

export const defaultFileName = (format: ExportFormat, date = new Date()): string =>
  `contacts-${stamp(date)}.${format}`

/**
 * Sérialise puis délègue l'écriture au process principal, qui seul décide du
 * dialogue, du BOM UTF-8 et des fins de ligne selon la plateforme.
 */
export async function exportContacts(
  contacts: AnnotatedContact[],
  options: ExportOptions
): Promise<SaveResult> {
  const defaultName = defaultFileName(options.format)

  if (options.format === 'xlsx') {
    const bytes = await buildXlsx(contacts, options.columns)
    return window.api.saveExport({ format: 'xlsx', defaultName, bytes })
  }

  const text =
    options.format === 'vcf'
      ? toVcf(contacts)
      : toCsv(contacts, { columns: options.columns, separator: options.separator })

  return window.api.saveExport({ format: options.format, defaultName, text })
}
