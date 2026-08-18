/**
 * Écriture d'archives ZIP minimales, sans dépendance.
 *
 * Suffisant pour produire un .xlsx : entrées connues à l'avance, tailles
 * connues avant écriture (donc pas de descripteur de données), pas de Zip64.
 * La compression utilise `CompressionStream('deflate-raw')`, disponible dans
 * Chromium comme dans Node ; à défaut, les entrées sont stockées telles quelles.
 */
export type ZipEntry = {
  name: string
  data: Uint8Array
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let i = 0; i < 256; i++) {
    let value = i
    for (let bit = 0; bit < 8; bit++) {
      value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1
    }
    table[i] = value >>> 0
  }
  return table
})()

export function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8)
  }
  return (crc ^ 0xffffffff) >>> 0
}

async function deflateRaw(bytes: Uint8Array): Promise<Uint8Array | null> {
  if (typeof CompressionStream === 'undefined') return null
  try {
    const stream = new Blob([bytes as BlobPart])
      .stream()
      .pipeThrough(new CompressionStream('deflate-raw'))
    return new Uint8Array(await new Response(stream).arrayBuffer())
  } catch {
    return null
  }
}

class ByteWriter {
  private chunks: Uint8Array[] = []
  private length = 0

  push(bytes: Uint8Array): void {
    this.chunks.push(bytes)
    this.length += bytes.length
  }

  u16(value: number): void {
    this.push(new Uint8Array([value & 0xff, (value >>> 8) & 0xff]))
  }

  u32(value: number): void {
    this.push(
      new Uint8Array([
        value & 0xff,
        (value >>> 8) & 0xff,
        (value >>> 16) & 0xff,
        (value >>> 24) & 0xff
      ])
    )
  }

  get offset(): number {
    return this.length
  }

  toUint8Array(): Uint8Array {
    const result = new Uint8Array(this.length)
    let at = 0
    for (const chunk of this.chunks) {
      result.set(chunk, at)
      at += chunk.length
    }
    return result
  }
}

// Horodatage MS-DOS fixe (1er janvier 1980) : une archive identique pour des
// données identiques, ce qui rend les tests reproductibles.
const DOS_TIME = 0
const DOS_DATE = 0x0021

/** Assemble une archive ZIP à partir d'entrées déjà en mémoire. */
export async function createZip(entries: ZipEntry[]): Promise<Uint8Array> {
  const encoder = new TextEncoder()
  const out = new ByteWriter()
  const central: Array<{
    name: Uint8Array
    crc: number
    method: number
    compressedSize: number
    size: number
    offset: number
  }> = []

  for (const entry of entries) {
    const name = encoder.encode(entry.name)
    const crc = crc32(entry.data)
    const compressed = await deflateRaw(entry.data)
    const useDeflate = compressed !== null && compressed.length < entry.data.length
    const payload = useDeflate ? compressed : entry.data
    const method = useDeflate ? 8 : 0
    const offset = out.offset

    out.u32(0x04034b50)
    out.u16(20)
    out.u16(0x0800) // noms de fichiers en UTF-8
    out.u16(method)
    out.u16(DOS_TIME)
    out.u16(DOS_DATE)
    out.u32(crc)
    out.u32(payload.length)
    out.u32(entry.data.length)
    out.u16(name.length)
    out.u16(0)
    out.push(name)
    out.push(payload)

    central.push({
      name,
      crc,
      method,
      compressedSize: payload.length,
      size: entry.data.length,
      offset
    })
  }

  const centralStart = out.offset
  for (const item of central) {
    out.u32(0x02014b50)
    out.u16(20) // version d'écriture
    out.u16(20) // version minimale de lecture
    out.u16(0x0800)
    out.u16(item.method)
    out.u16(DOS_TIME)
    out.u16(DOS_DATE)
    out.u32(item.crc)
    out.u32(item.compressedSize)
    out.u32(item.size)
    out.u16(item.name.length)
    out.u16(0) // extra
    out.u16(0) // commentaire
    out.u16(0) // disque
    out.u16(0) // attributs internes
    out.u32(0) // attributs externes
    out.u32(item.offset)
    out.push(item.name)
  }
  const centralSize = out.offset - centralStart

  out.u32(0x06054b50)
  out.u16(0)
  out.u16(0)
  out.u16(central.length)
  out.u16(central.length)
  out.u32(centralSize)
  out.u32(centralStart)
  out.u16(0)

  return out.toUint8Array()
}
