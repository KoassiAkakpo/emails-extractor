import type { AnnotatedContact, ExportColumn, ExportFormat, SaveResult } from './core/types'
import { encodeText, EXPORT_CONVENTIONS } from './core/file-conventions'
import { toCsv, toVcf } from './core/serialize'
import { buildXlsx } from './core/xlsx'
import { saveFile } from './platform/save-file'

export type ExportOptions = {
  format: ExportFormat
  columns: ExportColumn[]
  separator: ',' | ';'
}

/** Type MIME et libellé du sélecteur, par format. */
const FILE_TYPES: Record<ExportFormat, { mime: string; description: string }> = {
  csv: { mime: 'text/csv', description: 'CSV (Excel, Google Sheets)' },
  xlsx: {
    mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    description: 'Classeur Excel'
  },
  vcf: { mime: 'text/vcard', description: 'vCard (Contacts, Outlook)' }
}

const stamp = (date: Date): string =>
  [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0')
  ].join('-')

export const defaultFileName = (format: ExportFormat, date = new Date()): string =>
  `contacts-${stamp(date)}.${format}`

/** Sérialise les contacts au format demandé, conventions de fichier incluses. */
export async function serializeExport(
  contacts: AnnotatedContact[],
  options: ExportOptions
): Promise<Uint8Array> {
  if (options.format === 'xlsx') return buildXlsx(contacts, options.columns)

  const text =
    options.format === 'vcf'
      ? toVcf(contacts)
      : toCsv(contacts, { columns: options.columns, separator: options.separator })

  return encodeText(text, EXPORT_CONVENTIONS[options.format])
}

/** Sérialise puis propose l'enregistrement du fichier. */
export async function exportContacts(
  contacts: AnnotatedContact[],
  options: ExportOptions
): Promise<SaveResult> {
  const bytes = await serializeExport(contacts, options)
  return saveFile({
    name: defaultFileName(options.format),
    extension: `.${options.format}`,
    ...FILE_TYPES[options.format],
    bytes
  })
}
