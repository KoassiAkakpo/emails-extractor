export type FileConventions = {
  /** Ajoute le BOM UTF-8 : sans lui, Excel FR affiche les accents cassés. */
  bom?: boolean
  /** Fin de ligne cible ; Excel et Notepad attendent CRLF. */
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

/**
 * Sérialise un texte en octets prêts à écrire. Sur le web il n'y a pas d'`os.EOL`
 * à interroger : le CSV est donc toujours produit en CRLF, ce que demandent à la
 * fois la RFC 4180 et Excel, et ce que macOS lit sans difficulté.
 */
export function encodeText(text: string, conventions: FileConventions = {}): Uint8Array {
  return new TextEncoder().encode(applyFileConventions(text, conventions))
}

/** Conventions d'écriture des formats textuels. Le XLSX est déjà binaire. */
export const EXPORT_CONVENTIONS: Record<'csv' | 'vcf', FileConventions> = {
  csv: { bom: true, eol: '\r\n' },
  // Le contenu vCard porte déjà ses CRLF, imposés par la spécification.
  vcf: {}
}
