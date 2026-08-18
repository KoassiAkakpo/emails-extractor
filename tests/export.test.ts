import { beforeEach, describe, expect, it } from 'vitest'
import { annotateAll, resetIds } from '../src/renderer/core/annotate'
import { toCsv, toEmailList, toTsv, toVcf } from '../src/renderer/core/serialize'

beforeEach(() => resetIds())

const contacts = annotateAll([
  { name: 'Alice Martin', email: 'alice@example.org' },
  { name: '', email: 'bob@example.net' }
])

describe('toCsv avec options', () => {
  it('accepte le séparateur point-virgule', () => {
    const csv = toCsv(contacts, { separator: ';', columns: ['fullName', 'email'] })
    expect(csv.split('\n')[1]).toBe('"Alice Martin";"alice@example.org"')
  })

  it('exporte les colonnes demandées, dans l’ordre demandé', () => {
    const csv = toCsv(contacts, { columns: ['email', 'domain', 'status'] })
    expect(csv.split('\n')[0]).toBe('"Email","Domaine","Valide"')
    expect(csv.split('\n')[1]).toBe('"alice@example.org","example.org","Valide"')
  })

  it('respecte la fin de ligne demandée', () => {
    expect(toCsv(contacts, { eol: '\r\n' })).toContain('\r\n')
  })

  it('n’ajoute pas de BOM (c’est le rôle de l’écriture du fichier)', () => {
    expect(toCsv(contacts).charCodeAt(0)).not.toBe(0xfeff)
  })
})

describe('toTsv', () => {
  it('neutralise les tabulations contenues dans une cellule', () => {
    const dirty = annotateAll([{ name: 'Alice\tMartin', email: 'a@x.fr' }])
    expect(toTsv(dirty).split('\n')[1]).toBe('Alice Martin\ta@x.fr')
  })
})

describe('toVcf', () => {
  const vcf = toVcf(contacts)

  it('produit une fiche par contact, en CRLF', () => {
    expect(vcf.match(/BEGIN:VCARD/g)).toHaveLength(2)
    expect(vcf).toContain('\r\n')
    expect(vcf).toContain('VERSION:3.0')
  })

  it('remplit N avec le nom puis le prénom', () => {
    expect(vcf).toContain('FN:Alice Martin')
    expect(vcf).toContain('N:Martin;Alice;;;')
  })

  it('se rabat sur la partie locale quand le nom manque', () => {
    expect(vcf).toContain('FN:bob')
  })

  it('échappe réellement les caractères réservés', () => {
    const tricky = annotateAll([{ name: 'Martin; Alice, dite "A"', email: 'a@x.fr' }])
    const output = toVcf(tricky)
    // Un point-virgule non échappé casserait la structure du champ N.
    expect(output).toContain('FN:Martin\\; Alice\\, dite "A"')
    expect(output).not.toContain('FN:Martin; Alice')
  })

  it('renvoie une chaîne vide sans contact', () => {
    expect(toVcf([])).toBe('')
  })
})

describe('toEmailList', () => {
  it('ne garde que les adresses', () => {
    expect(toEmailList(contacts)).toBe('alice@example.org, bob@example.net')
  })

  it('accepte le point-virgule, attendu par Outlook', () => {
    expect(toEmailList(contacts, '; ')).toBe('alice@example.org; bob@example.net')
  })
})
