import { writeFile } from 'node:fs/promises'
import { EOL } from 'node:os'
import { applyFileConventions, type FileConventions } from '../shared/file-conventions'

export type ExportPayload = {
  text?: string
  bytes?: Uint8Array
  conventions?: FileConventions
  /** Utilise la fin de ligne de la plateforme courante. */
  platformEol?: boolean
}

/**
 * Écrit un export sur le disque. Séparé du dialogue d'enregistrement pour
 * pouvoir être testé sans Electron.
 */
export async function writeExport(path: string, payload: ExportPayload): Promise<void> {
  if (payload.bytes) {
    await writeFile(path, payload.bytes)
    return
  }
  const conventions: FileConventions = {
    ...payload.conventions,
    eol: payload.platformEol ? EOL : payload.conventions?.eol
  }
  await writeFile(path, applyFileConventions(payload.text ?? '', conventions), 'utf8')
}
