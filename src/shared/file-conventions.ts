export type FileConventions = {
  /** Ajoute le BOM UTF-8 : sans lui, Excel FR affiche les accents cassés. */
  bom?: boolean
  /** Fin de ligne cible ; sous Windows, Excel et Notepad attendent CRLF. */
  eol?: string
}

const BOM = '﻿'

/**
 * Applique les conventions d'un fichier texte destiné à un tableur.
 * Fonction pure et sans dépendance : c'est elle qui porte la règle « BOM +
 * CRLF » du §1.1 de FEATURE.md, et elle est testable seule.
 */
export function applyFileConventions(text: string, conventions: FileConventions = {}): string {
  const { bom = false, eol } = conventions
  let output = text
  if (eol && eol !== '\n') output = output.replace(/\r?\n/g, eol)
  // Jamais deux BOM : le contenu peut déjà en porter un (fichier relu).
  if (bom && !output.startsWith(BOM)) output = BOM + output
  if (!bom && output.startsWith(BOM)) output = output.slice(BOM.length)
  return output
}
