const UTF8_STRICT = new TextDecoder('utf-8', { fatal: true })
const UTF8 = new TextDecoder('utf-8')
const LATIN1 = new TextDecoder('windows-1252')

/**
 * Décode des octets en texte. Les exports Outlook et les vieux fichiers .txt
 * français sont souvent en windows-1252 : on ne bascule dessus que si le
 * décodage UTF-8 strict échoue, pour ne jamais casser un fichier UTF-8 valide.
 */
export function decodeBytes(bytes: Uint8Array): string {
  let text: string
  try {
    text = UTF8_STRICT.decode(bytes)
  } catch {
    text = LATIN1.decode(bytes)
  }
  // Retire le BOM éventuel, sinon il colle au premier champ.
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
}

/** Décodage tolérant, pour les fragments dont l'encodage est déjà connu. */
export function decodeUtf8(bytes: Uint8Array): string {
  return UTF8.decode(bytes)
}

export function decodeLatin1(bytes: Uint8Array): string {
  return LATIN1.decode(bytes)
}
