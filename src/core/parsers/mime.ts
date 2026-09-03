import { decodeLatin1, decodeUtf8 } from '../decode'

const base64ToBytes = (value: string): Uint8Array => {
  const binary = atob(value.replace(/\s+/g, ''))
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

const decodeWith = (charset: string, bytes: Uint8Array): string =>
  /utf-?8/i.test(charset) ? decodeUtf8(bytes) : decodeLatin1(bytes)

/**
 * Décode les « encoded-words » RFC 2047 des en-têtes d'email :
 * `=?UTF-8?B?SsO0bA==?=` ou `=?ISO-8859-1?Q?Jo=EBl?=`. Sans cela, les noms
 * accentués arrivent illisibles depuis un .eml réel.
 */
export function decodeEncodedWords(value: string): string {
  return value.replace(
    /=\?([^?]+)\?([BbQq])\?([^?]*)\?=/g,
    (whole, charset: string, encoding: string, payload: string) => {
      try {
        if (encoding.toUpperCase() === 'B') return decodeWith(charset, base64ToBytes(payload))
        const bytes: number[] = []
        let index = 0
        while (index < payload.length) {
          const char = payload[index]
          if (char === '=' && index + 2 < payload.length) {
            bytes.push(parseInt(payload.slice(index + 1, index + 3), 16))
            index += 3
          } else {
            bytes.push(char === '_' ? 0x20 : char.charCodeAt(0))
            index += 1
          }
        }
        return decodeWith(charset, new Uint8Array(bytes))
      } catch {
        // Un encoded-word malformé ne doit pas faire échouer tout le fichier.
        return whole
      }
    }
  )
}

/** Décode le quoted-printable d'un corps de message (`=E9`, `=\n` de fin de ligne). */
export function decodeQuotedPrintable(value: string): string {
  return value
    .replace(/=\r?\n/g, '')
    .replace(/=([0-9A-Fa-f]{2})/g, (_whole, hex: string) => String.fromCharCode(parseInt(hex, 16)))
}
