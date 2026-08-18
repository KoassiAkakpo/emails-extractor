import type { AnnotatedContact, Contact, ExportColumn } from '../../shared/types'
import { createZip, type ZipEntry } from './zip'
import { COLUMN_LABELS, toRows } from './serialize'

const escapeXml = (value: string): string =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    // Les caractères de contrôle rendent le classeur illisible pour Excel : leur
    // présence dans cette classe est volontaire.
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')

/** Référence de colonne A, B… Z, AA, AB… */
export function columnLetter(index: number): string {
  let letters = ''
  let value = index + 1
  while (value > 0) {
    const remainder = (value - 1) % 26
    letters = String.fromCharCode(65 + remainder) + letters
    value = Math.floor((value - 1) / 26)
  }
  return letters
}

const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`

const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`

const WORKBOOK = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheets><sheet name="Contacts" sheetId="1" r:id="rId1"/></sheets>
</workbook>`

const WORKBOOK_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`

// Deux polices (normale, gras) et deux styles : le style 1 sert à l'en-tête.
const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>
<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>
<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`

/** Largeur de colonne approchée, bornée pour rester lisible. */
function columnWidth(header: string, values: string[]): number {
  let longest = header.length
  for (const value of values) longest = Math.max(longest, value.length)
  return Math.min(Math.max(longest + 2, 10), 46)
}

function sheetXml(header: string[], rows: string[][]): string {
  const cell = (rowIndex: number, columnIndex: number, value: string, style: number): string => {
    if (!value) return ''
    const reference = `${columnLetter(columnIndex)}${rowIndex}`
    const styleAttribute = style > 0 ? ` s="${style}"` : ''
    // `inlineStr` garde les adresses en texte : Excel n'en fait pas des liens.
    return `<c r="${reference}"${styleAttribute} t="inlineStr"><is><t xml:space="preserve">${escapeXml(value)}</t></is></c>`
  }

  const cols = header
    .map((label, index) => {
      const width = columnWidth(
        label,
        rows.map((row) => row[index] ?? '')
      )
      return `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`
    })
    .join('')

  const body = [
    `<row r="1">${header.map((label, index) => cell(1, index, label, 1)).join('')}</row>`,
    ...rows.map(
      (row, rowIndex) =>
        `<row r="${rowIndex + 2}">${row
          .map((value, index) => cell(rowIndex + 2, index, value, 0))
          .join('')}</row>`
    )
  ].join('')

  const dimension = `A1:${columnLetter(Math.max(header.length - 1, 0))}${rows.length + 1}`

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<dimension ref="${dimension}"/>
<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
<sheetFormatPr defaultRowHeight="15"/>
<cols>${cols}</cols>
<sheetData>${body}</sheetData>
<autoFilter ref="${dimension}"/>
</worksheet>`
}

/**
 * Produit un classeur .xlsx à une feuille : en-tête en gras et figée, largeurs
 * de colonnes ajustées, adresses en texte brut. Écrit sans dépendance (§1.2 de
 * FEATURE.md) ; les tests relisent le résultat avec un vrai lecteur XLSX.
 */
export async function buildXlsx(
  contacts: Array<Contact | AnnotatedContact>,
  columns: ExportColumn[]
): Promise<Uint8Array> {
  const safeColumns = columns.length > 0 ? columns : (['fullName', 'email'] as ExportColumn[])
  const { header, rows } = toRows(contacts, safeColumns)
  const encoder = new TextEncoder()
  const entries: ZipEntry[] = [
    { name: '[Content_Types].xml', data: encoder.encode(CONTENT_TYPES) },
    { name: '_rels/.rels', data: encoder.encode(ROOT_RELS) },
    { name: 'xl/workbook.xml', data: encoder.encode(WORKBOOK) },
    { name: 'xl/_rels/workbook.xml.rels', data: encoder.encode(WORKBOOK_RELS) },
    { name: 'xl/styles.xml', data: encoder.encode(STYLES) },
    { name: 'xl/worksheets/sheet1.xml', data: encoder.encode(sheetXml(header, rows)) }
  ]
  return createZip(entries)
}

export { COLUMN_LABELS }
