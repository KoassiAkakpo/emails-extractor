import type { SaveResult } from '../core/types'

export type SaveTarget = {
  /** Nom proposé, extension incluse. */
  name: string
  /** Type MIME, utilisé par le sélecteur et par le blob de repli. */
  mime: string
  extension: string
  /** Libellé du type de fichier dans le sélecteur natif. */
  description: string
  bytes: Uint8Array
}

type SaveFilePicker = (options: {
  suggestedName?: string
  types?: Array<{ description?: string; accept: Record<string, string[]> }>
}) => Promise<FileSystemFileHandle>

const picker = (): SaveFilePicker | undefined =>
  (window as unknown as { showSaveFilePicker?: SaveFilePicker }).showSaveFilePicker

/**
 * Enregistre des octets sur le disque de l'utilisateur.
 *
 * Deux chemins, selon le navigateur :
 *
 * - File System Access API (Chrome, Edge, Opera, en contexte sécurisé) : un vrai
 *   sélecteur d'emplacement, l'équivalent de l'ancien `dialog.showSaveDialog`.
 *   C'est le seul chemin capable de distinguer un abandon d'un échec.
 * - téléchargement classique (Firefox, Safari) : le fichier part dans le dossier
 *   de téléchargements sans question. On ne peut alors ni connaître la
 *   destination, ni détecter un refus — l'appel est donc toujours « réussi ».
 */
export async function saveFile(target: SaveTarget): Promise<SaveResult> {
  const showSaveFilePicker = picker()
  // `slice()` détache la vue de son ArrayBuffer d'origine : sans cela un buffer
  // partagé pourrait être réutilisé avant que le blob ne soit lu.
  const blob = new Blob([target.bytes.slice()], { type: target.mime })

  if (showSaveFilePicker) {
    try {
      const handle = await showSaveFilePicker({
        suggestedName: target.name,
        types: [{ description: target.description, accept: { [target.mime]: [target.extension] } }]
      })
      const writable = await handle.createWritable()
      await writable.write(blob)
      await writable.close()
      return { ok: true }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        return { ok: false, canceled: true }
      }
      return { ok: false, canceled: false, error: (error as Error).message }
    }
  }

  try {
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = target.name
    link.className = 'is-offscreen'
    document.body.appendChild(link)
    link.click()
    link.remove()
    // Le navigateur a besoin de l'URL le temps de démarrer le téléchargement.
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
    return { ok: true }
  } catch (error) {
    return { ok: false, canceled: false, error: (error as Error).message }
  }
}
