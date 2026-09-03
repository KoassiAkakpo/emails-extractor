import type { ImportResult, ImportedFile } from '../core/types'

/** Extensions proposées dans le sélecteur de fichiers (§2.1 de FEATURE.md). */
const ACCEPT = [
  '.txt',
  '.md',
  '.log',
  '.csv',
  '.tsv',
  '.eml',
  '.msg',
  '.html',
  '.htm',
  '.vcf',
  '.vcard'
].join(',')

const MAX_BYTES = 64 * 1024 * 1024

/**
 * Lit une liste de fichiers en octets bruts. Le décodage et l'analyse ont lieu
 * dans `core/`, sur des fonctions pures : ce module ne fait que de la lecture.
 */
export async function readFiles(list: FileList | File[]): Promise<ImportResult> {
  const files: ImportedFile[] = []
  const errors: string[] = []
  for (const file of Array.from(list)) {
    if (file.size > MAX_BYTES) {
      errors.push(`${file.name} : fichier trop volumineux (plus de 64 Mo).`)
      continue
    }
    try {
      files.push({ name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) })
    } catch (error) {
      errors.push(`${file.name} : lecture impossible (${(error as Error).message}).`)
    }
  }
  return { files, errors }
}

/**
 * Ouvre le sélecteur de fichiers du navigateur.
 *
 * Remplace `dialog.showOpenDialog` : un `<input type="file">` jetable, déclenché
 * par le clic de l'utilisateur. L'élément est retiré du document dès la réponse,
 * et l'abandon du sélecteur résout la promesse avec une liste vide.
 */
export function pickFiles(): Promise<ImportResult> {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.multiple = true
    input.accept = ACCEPT
    input.className = 'is-offscreen'

    let settled = false
    const finish = (result: ImportResult | Promise<ImportResult>): void => {
      if (settled) return
      settled = true
      input.remove()
      void Promise.resolve(result).then(resolve)
    }

    input.addEventListener('change', () => {
      finish(input.files ? readFiles(input.files) : { files: [], errors: [] })
    })
    // Firefox et Safari n'ont pas toujours émis `cancel` ; le repli est le
    // retour de focus sur la fenêtre, qui suit la fermeture du sélecteur.
    input.addEventListener('cancel', () => finish({ files: [], errors: [] }))
    window.addEventListener(
      'focus',
      () => {
        // Laisse `change` gagner la course quand des fichiers ont été choisis.
        setTimeout(() => finish({ files: [], errors: [] }), 400)
      },
      { once: true }
    )

    document.body.appendChild(input)
    input.click()
  })
}
