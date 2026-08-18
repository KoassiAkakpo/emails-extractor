import { beforeEach, describe, expect, it } from 'vitest'
import { annotateAll, resetIds } from '../src/renderer/core/annotate'
import { aliasKey, findNearDuplicates } from '../src/renderer/core/near-dupes'

beforeEach(() => resetIds())

describe('aliasKey', () => {
  it('retire l’alias +tag', () => {
    expect(aliasKey('alice+asso@example.com')).toBe('alice@example.com')
  })

  it('ignore les points chez Gmail seulement', () => {
    expect(aliasKey('a.l.i.c.e@gmail.com')).toBe('alice@gmail.com')
    expect(aliasKey('a.l.i.c.e@example.com')).toBe('a.l.i.c.e@example.com')
  })

  it('ramène googlemail.com à gmail.com', () => {
    expect(aliasKey('alice@googlemail.com')).toBe('alice@gmail.com')
  })
})

describe('findNearDuplicates', () => {
  it('regroupe les alias Gmail', () => {
    const contacts = annotateAll([
      { name: 'Alice', email: 'alice@gmail.com' },
      { name: 'Alice', email: 'al.ice+asso@gmail.com' }
    ])
    const groups = findNearDuplicates(contacts)
    expect(groups.some((group) => group.reason === 'alias' && group.ids.length === 2)).toBe(true)
  })

  it('regroupe une même partie locale sur deux domaines', () => {
    const contacts = annotateAll([
      { name: '', email: 'a.martin@example.org' },
      { name: '', email: 'a.martin@example.net' }
    ])
    const groups = findNearDuplicates(contacts)
    expect(groups.some((group) => group.reason === 'same-local')).toBe(true)
  })

  it('regroupe un même nom sur deux adresses, ordre des mots indifférent', () => {
    const contacts = annotateAll([
      { name: 'Alice Martin', email: 'a@x.fr' },
      { name: 'MARTIN Alice', email: 'b@y.fr' }
    ])
    const groups = findNearDuplicates(contacts)
    expect(groups.some((group) => group.reason === 'same-name')).toBe(true)
  })

  it('ne signale rien sur une liste sans ressemblance', () => {
    const contacts = annotateAll([
      { name: 'Alice Martin', email: 'alice@example.org' },
      { name: 'Bob Diallo', email: 'bob@example.net' }
    ])
    expect(findNearDuplicates(contacts)).toEqual([])
  })

  it('ne signale pas deux fois le même ensemble de contacts', () => {
    const contacts = annotateAll([
      { name: 'Alice', email: 'alice@gmail.com' },
      { name: 'Alice', email: 'alice+x@gmail.com' }
    ])
    const signatures = findNearDuplicates(contacts).map((group) => group.ids.join(','))
    expect(new Set(signatures).size).toBe(signatures.length)
  })

  it('ne supprime aucun contact', () => {
    const contacts = annotateAll([
      { name: 'Alice', email: 'alice@gmail.com' },
      { name: 'Alice', email: 'alice+x@gmail.com' }
    ])
    findNearDuplicates(contacts)
    expect(contacts).toHaveLength(2)
  })
})

describe('annotateAll', () => {
  it('enrichit chaque contact et attribue des identifiants uniques', () => {
    const [first, second] = annotateAll([
      { name: 'MAMADOU SYLLA', email: 'M.Sylla@Example.NET' },
      { name: '', email: 'contact@gmial.com' }
    ])
    expect(first).toMatchObject({
      id: 1,
      domain: 'example.net',
      firstName: 'MAMADOU',
      lastName: 'SYLLA',
      status: 'valid'
    })
    expect(second).toMatchObject({ id: 2, domain: 'gmial.com', status: 'doubtful' })
    expect(second.issues.map((issue) => issue.type)).toEqual(['domain-typo', 'role'])
  })
})
