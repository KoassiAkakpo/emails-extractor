import type { Contact, ImportedFile } from '../../../shared/types'
import { decodeBytes } from '../decode'
import { extractContacts } from '../extract'
import { parseCsv } from './csv'
import { parseEml } from './eml'
import { parseHtml } from './html'
import { parseMsg } from './msg'
import { parseVcf } from './vcf'

export const SUPPORTED_EXTENSIONS = [
  'txt',
  'md',
  'text',
  'log',
  'csv',
  'tsv',
  'eml',
  'emlx',
  'msg',
  'html',
  'htm',
  'vcf',
  'vcard',
  'json'
] as const

export type ParseOutcome = {
  contacts: Contact[]
  /** Message destiné à l'utilisateur quand un fichier n'a rien donné. */
  warning?: string
}

export const extensionOf = (fileName: string): string => {
  const dot = fileName.lastIndexOf('.')
  return dot === -1 ? '' : fileName.slice(dot + 1).toLowerCase()
}

export const isSupported = (fileName: string): boolean =>
  (SUPPORTED_EXTENSIONS as readonly string[]).includes(extensionOf(fileName))

/**
 * Aiguille un fichier vers son parseur et étiquette chaque contact avec son
 * fichier d'origine. Un format non reconnu est refusé explicitement plutôt que
 * traité en silence comme du texte.
 */
export function parseFile(file: ImportedFile): ParseOutcome {
  const extension = extensionOf(file.name)
  if (!isSupported(file.name)) {
    return {
      contacts: [],
      warning: `${file.name} : format « .${extension || '?'} » non pris en charge.`
    }
  }

  let contacts: Contact[]
  switch (extension) {
    case 'msg':
      contacts = parseMsg(file.bytes)
      break
    case 'eml':
    case 'emlx':
      contacts = parseEml(decodeBytes(file.bytes))
      break
    case 'html':
    case 'htm':
      contacts = parseHtml(decodeBytes(file.bytes))
      break
    case 'csv':
    case 'tsv':
      contacts = parseCsv(decodeBytes(file.bytes))
      break
    case 'vcf':
    case 'vcard':
      contacts = parseVcf(decodeBytes(file.bytes))
      break
    default:
      contacts = extractContacts(decodeBytes(file.bytes))
  }

  const labelled = contacts.map((contact) => ({ ...contact, source: file.name }))
  if (labelled.length === 0) {
    const detail = extension === 'msg' ? ' Les .msg protégés ou chiffrés ne sont pas lisibles.' : ''
    return { contacts: [], warning: `${file.name} : aucune adresse trouvée.${detail}` }
  }
  return { contacts: labelled }
}
