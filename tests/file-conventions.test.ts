import { describe, expect, it } from 'vitest'
import { applyFileConventions, encodeText, EXPORT_CONVENTIONS } from '../src/core/file-conventions'
import { annotateAll, resetIds } from '../src/core/annotate'
import { toCsv, toVcf } from '../src/core/serialize'
import { serializeExport } from '../src/export'

const BOM = 0xfeff
const decode = (bytes: Uint8Array): string => new TextDecoder('utf-8').decode(bytes)

describe('applyFileConventions', () => {
  it('ajoute le BOM UTF-8 quand il est demandé', () => {
    expect(applyFileConventions('nom;email', { bom: true }).charCodeAt(0)).toBe(BOM)
  })

  it('n’ajoute jamais deux BOM', () => {
    const once = applyFileConventions('a', { bom: true })
    expect(applyFileConventions(once, { bom: true })).toBe(once)
  })

  it('retire un BOM déjà présent quand il n’est pas voulu', () => {
    expect(applyFileConventions('﻿a', {}).charCodeAt(0)).not.toBe(BOM)
  })

  it('convertit les fins de ligne', () => {
    expect(applyFileConventions('a\nb', { eol: '\r\n' })).toBe('a\r\nb')
  })

  it('ne double pas un CR déjà présent', () => {
    expect(applyFileConventions('a\r\nb', { eol: '\r\n' })).toBe('a\r\nb')
  })

  it('laisse le texte intact sans conventions', () => {
    expect(applyFileConventions('a\nb')).toBe('a\nb')
  })
})

describe('encodeText', () => {
  it('produit les trois octets du BOM UTF-8 en tête', () => {
    const bytes = encodeText('a', { bom: true })
    expect(Array.from(bytes.slice(0, 3))).toEqual([0xef, 0xbb, 0xbf])
  })

  it('encode les accents en UTF-8, pas en latin-1', () => {
    // « é » vaut deux octets en UTF-8 ; un seul signalerait un mauvais encodage.
    expect(encodeText('é')).toHaveLength(2)
    expect(decode(encodeText('é'))).toBe('é')
  })
})

describe("conventions par format d'export", () => {
  it('impose BOM et CRLF au CSV, rien au vCard', () => {
    expect(EXPORT_CONVENTIONS.csv).toEqual({ bom: true, eol: '\r\n' })
    expect(EXPORT_CONVENTIONS.vcf).toEqual({})
  })
})

describe('serializeExport', () => {
  resetIds()
  const contacts = annotateAll([
    { name: 'Aline Bakö', email: 'aline@example.org' },
    { name: '', email: 'bob@example.net' }
  ])

  it('produit un CSV avec BOM et CRLF, lisible par Excel FR', async () => {
    const bytes = await serializeExport(contacts, {
      format: 'csv',
      columns: ['fullName', 'email'],
      separator: ';'
    })
    expect(Array.from(bytes.slice(0, 3))).toEqual([0xef, 0xbb, 0xbf])
    const text = decode(bytes)
    expect(text).toContain('\r\n')
    expect(text).toContain('"Aline Bakö";"aline@example.org"')
    // Les accents survivent à l'aller-retour d'encodage.
    expect(text).toContain('Bakö')
  })

  it('produit un vCard sans BOM, ses CRLF venant de la spécification', async () => {
    const bytes = await serializeExport(contacts, {
      format: 'vcf',
      columns: [],
      separator: ';'
    })
    expect(Array.from(bytes.slice(0, 3))).not.toEqual([0xef, 0xbb, 0xbf])
    expect(decode(bytes)).toBe(toVcf(contacts))
  })

  it('produit un XLSX, qui est une archive ZIP', async () => {
    const bytes = await serializeExport(contacts, {
      format: 'xlsx',
      columns: ['fullName', 'email'],
      separator: ';'
    })
    // « PK » : signature d'entrée locale d'une archive ZIP.
    expect(Array.from(bytes.slice(0, 2))).toEqual([0x50, 0x4b])
  })

  it('n’altère pas la sérialisation elle-même', async () => {
    const options = { format: 'csv' as const, columns: ['email' as const], separator: ',' as const }
    const bytes = await serializeExport(contacts, options)
    const expected = toCsv(contacts, { columns: ['email'], separator: ',' })
    expect(
      decode(bytes)
        .replace(/^\uFEFF/, '')
        .replace(/\r\n/g, '\n')
    ).toBe(expected)
  })
})
