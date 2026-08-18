import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { applyFileConventions } from '../src/shared/file-conventions'
import { writeExport } from '../src/main/write-file'
import { annotateAll } from '../src/renderer/core/annotate'
import { toCsv, toVcf } from '../src/renderer/core/serialize'
import { buildXlsx } from '../src/renderer/core/xlsx'

const BOM = '﻿'
const tempPath = (name: string): string => join(mkdtempSync(join(tmpdir(), 'export-')), name)

describe('applyFileConventions', () => {
  it('ajoute le BOM UTF-8', () => {
    expect(applyFileConventions('a,b', { bom: true })).toBe(BOM + 'a,b')
  })

  it('n’ajoute jamais deux BOM', () => {
    expect(applyFileConventions(BOM + 'a,b', { bom: true })).toBe(BOM + 'a,b')
  })

  it('retire un BOM existant si le format n’en veut pas', () => {
    expect(applyFileConventions(BOM + 'a,b', { bom: false })).toBe('a,b')
  })

  it('convertit les fins de ligne', () => {
    expect(applyFileConventions('a\nb\nc', { eol: '\r\n' })).toBe('a\r\nb\r\nc')
  })

  it('ne double pas les CR déjà présents', () => {
    expect(applyFileConventions('a\r\nb', { eol: '\r\n' })).toBe('a\r\nb')
  })

  it('laisse le texte intact sans option', () => {
    expect(applyFileConventions('a\nb')).toBe('a\nb')
  })
})

describe('writeExport', () => {
  const contacts = annotateAll([
    { name: 'Joël Dupont', email: 'joel@example.org' },
    { name: 'Odile NDIAYE', email: 'o.ndiaye@institut.example.org' }
  ])

  it('écrit un CSV lisible par Excel FR : BOM, point-virgule, CRLF', async () => {
    const path = tempPath('contacts.csv')
    await writeExport(path, {
      text: toCsv(contacts, { columns: ['fullName', 'email'], separator: ';' }),
      conventions: { bom: true, eol: '\r\n' }
    })
    const raw = readFileSync(path)
    expect([raw[0], raw[1], raw[2]]).toEqual([0xef, 0xbb, 0xbf])
    const text = raw.toString('utf8')
    expect(text).toContain('"Joël Dupont";"joel@example.org"')
    expect(text.split('\r\n')).toHaveLength(3)
    // Les accents doivent survivre à l'aller-retour disque.
    expect(text).toContain('Joël')
  })

  it('écrit un vCard sans BOM, en conservant ses CRLF', async () => {
    const path = tempPath('contacts.vcf')
    await writeExport(path, { text: toVcf(contacts) })
    const raw = readFileSync(path)
    expect(raw[0]).not.toBe(0xef)
    const text = raw.toString('utf8')
    expect(text).toContain('BEGIN:VCARD\r\n')
    expect(text).toContain('FN:Joël Dupont')
    expect(text.match(/END:VCARD/g)).toHaveLength(2)
  })

  it('écrit un XLSX valide en octets bruts', async () => {
    const path = tempPath('contacts.xlsx')
    await writeExport(path, { bytes: await buildXlsx(contacts, ['fullName', 'email']) })
    expect(execFileSync('unzip', ['-t', path], { encoding: 'utf8' })).toContain('No errors')
    const raw = readFileSync(path)
    // Signature d'une archive ZIP : « PK\x03\x04 ».
    expect([raw[0], raw[1]]).toEqual([0x50, 0x4b])
  })

  it('privilégie les octets sur le texte quand les deux sont fournis', async () => {
    const path = tempPath('mixte.bin')
    await writeExport(path, { text: 'ignoré', bytes: new Uint8Array([1, 2, 3]) })
    expect(Array.from(readFileSync(path))).toEqual([1, 2, 3])
  })
})
