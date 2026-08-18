import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import ExcelJS from 'exceljs'
import { beforeEach, describe, expect, it } from 'vitest'
import { annotateAll, resetIds } from '../src/renderer/core/annotate'
import { buildXlsx, columnLetter } from '../src/renderer/core/xlsx'
import { crc32, createZip } from '../src/renderer/core/zip'

beforeEach(() => resetIds())

const contacts = () =>
  annotateAll([
    { name: 'Alice Martin', email: 'alice@example.org' },
    { name: 'Odile NDIAYE', email: 'o.ndiaye@institut.example.org' },
    { name: '', email: 'bob@gmial.com' }
  ])

const writeTemp = (name: string, bytes: Uint8Array): string => {
  const path = join(mkdtempSync(join(tmpdir(), 'xlsx-test-')), name)
  writeFileSync(path, bytes)
  return path
}

describe('crc32', () => {
  it('correspond à la valeur de référence', () => {
    // CRC32("123456789") = 0xCBF43926, valeur de contrôle standard.
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926)
  })
})

describe('createZip', () => {
  it('produit une archive lisible par unzip', async () => {
    const bytes = await createZip([
      { name: 'a.txt', data: new TextEncoder().encode('bonjour'.repeat(50)) },
      { name: 'dossier/b.txt', data: new TextEncoder().encode('x') }
    ])
    const path = writeTemp('archive.zip', bytes)
    expect(execFileSync('unzip', ['-t', path], { encoding: 'utf8' })).toContain('No errors')
    expect(execFileSync('unzip', ['-p', path, 'dossier/b.txt'], { encoding: 'utf8' })).toBe('x')
  })

  it('compresse les données répétitives', async () => {
    const data = new TextEncoder().encode('a'.repeat(5000))
    const bytes = await createZip([{ name: 'a.txt', data }])
    expect(bytes.length).toBeLessThan(data.length / 2)
  })
})

describe('columnLetter', () => {
  it('gère le passage à deux lettres', () => {
    expect(columnLetter(0)).toBe('A')
    expect(columnLetter(25)).toBe('Z')
    expect(columnLetter(26)).toBe('AA')
    expect(columnLetter(27)).toBe('AB')
  })
})

describe('buildXlsx', () => {
  it('produit un fichier que unzip valide', async () => {
    const bytes = await buildXlsx(contacts(), ['fullName', 'email'])
    const path = writeTemp('contacts.xlsx', bytes)
    expect(execFileSync('unzip', ['-t', path], { encoding: 'utf8' })).toContain('No errors')
  })

  it('est relu correctement par un vrai lecteur XLSX', async () => {
    const bytes = await buildXlsx(contacts(), ['fullName', 'email', 'domain', 'status'])
    const workbook = new ExcelJS.Workbook()
    await workbook.xlsx.load(Buffer.from(bytes) as unknown as ArrayBuffer)

    const sheet = workbook.getWorksheet('Contacts')
    expect(sheet).toBeDefined()
    expect(sheet?.getRow(1).values).toEqual([
      undefined,
      'Nom complet',
      'Email',
      'Domaine',
      'Valide'
    ])
    expect(sheet?.getRow(2).getCell(1).text).toBe('Alice Martin')
    expect(sheet?.getRow(2).getCell(2).text).toBe('alice@example.org')
    expect(sheet?.getRow(3).getCell(3).text).toBe('institut.example.org')
    expect(sheet?.getRow(4).getCell(4).text).toBe('À vérifier')
  })

  it('met l’en-tête en gras et fige la première ligne', async () => {
    const bytes = await buildXlsx(contacts(), ['fullName', 'email'])
    const workbook = new ExcelJS.Workbook()
    await workbook.xlsx.load(Buffer.from(bytes) as unknown as ArrayBuffer)
    const sheet = workbook.getWorksheet('Contacts')

    expect(sheet?.getRow(1).getCell(1).font?.bold).toBe(true)
    expect(sheet?.getRow(2).getCell(1).font?.bold).toBeFalsy()
    expect(sheet?.views?.[0]).toMatchObject({ state: 'frozen', ySplit: 1 })
  })

  it('garde les adresses en texte, sans lien hypertexte', async () => {
    const bytes = await buildXlsx(contacts(), ['email'])
    const workbook = new ExcelJS.Workbook()
    await workbook.xlsx.load(Buffer.from(bytes) as unknown as ArrayBuffer)
    const cell = workbook.getWorksheet('Contacts')?.getRow(2).getCell(1)
    expect(cell?.type).toBe(ExcelJS.ValueType.String)
    expect(cell?.value).toBe('alice@example.org')
  })

  it('échappe les caractères réservés du XML', async () => {
    const tricky = annotateAll([{ name: 'A & B <C> "D"', email: 'a@x.fr' }])
    const bytes = await buildXlsx(tricky, ['fullName'])
    const workbook = new ExcelJS.Workbook()
    await workbook.xlsx.load(Buffer.from(bytes) as unknown as ArrayBuffer)
    expect(workbook.getWorksheet('Contacts')?.getRow(2).getCell(1).text).toBe('A & B <C> "D"')
  })

  it('supporte un export volumineux', async () => {
    const many = annotateAll(
      Array.from({ length: 5000 }, (_, index) => ({
        name: `Contact ${index}`,
        email: `contact${index}@example.org`
      }))
    )
    const bytes = await buildXlsx(many, ['fullName', 'email'])
    const path = writeTemp('gros.xlsx', bytes)
    expect(execFileSync('unzip', ['-t', path], { encoding: 'utf8' })).toContain('No errors')
  })
})
