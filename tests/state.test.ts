import { beforeEach, describe, expect, it } from 'vitest'
import { resetIds } from '../src/renderer/core/annotate'
import { store } from '../src/renderer/state'

beforeEach(() => {
  store.clearAll()
  store.setDedupe(true)
  resetIds()
})

const pasteAndExtract = (text: string): void => {
  store.setPastedText(text)
  store.extract()
}

describe('extraction et dédoublonnage', () => {
  it('remplit la liste de travail depuis le texte collé', () => {
    pasteAndExtract('Alice <alice@example.org>, Bob <bob@example.net>')
    expect(store.snapshot().counts.total).toBe(2)
  })

  it('compte les doublons retirés', () => {
    pasteAndExtract('a@x.fr, A@X.FR')
    expect(store.snapshot()).toMatchObject({ duplicatesRemoved: 1 })
    expect(store.snapshot().counts.total).toBe(1)
  })

  it('rétablit les doublons quand l’option est décochée', () => {
    pasteAndExtract('a@x.fr, A@X.FR')
    store.setDedupe(false)
    expect(store.snapshot().counts.total).toBe(2)
    expect(store.snapshot().duplicatesRemoved).toBe(0)
  })

  it('cumule les contacts importés avec le texte collé', () => {
    pasteAndExtract('Alice <alice@example.org>')
    store.addImported([{ name: 'Bob', email: 'bob@x.fr', source: 'liste.eml' }])
    expect(store.snapshot().counts.total).toBe(2)
    expect(store.snapshot().contacts.some((contact) => contact.source === 'liste.eml')).toBe(true)
  })

  it('dédoublonne entre le texte et les fichiers importés', () => {
    pasteAndExtract('alice@example.org')
    store.addImported([{ name: 'Alice', email: 'ALICE@EXAMPLE.ORG', source: 'liste.eml' }])
    expect(store.snapshot().counts.total).toBe(1)
    // Le nom apporté par le fichier enrichit l'entrée sans nom.
    expect(store.snapshot().contacts[0].name).toBe('Alice')
  })
})

describe('filtres', () => {
  beforeEach(() => {
    pasteAndExtract(
      [
        'Alice Martin <alice@example.org>',
        'contact@example.org',
        'Bob <bob@gmial.com>',
        'cassé@',
        'Carol <carol@example.zzz>'
      ].join(', ')
    )
  })

  it('compte les états', () => {
    const counts = store.snapshot().counts
    expect(counts.total).toBe(4)
    expect(counts.doubtful).toBe(2)
    expect(counts.role).toBe(1)
  })

  it('filtre par état', () => {
    store.setFilter({ status: 'doubtful' })
    expect(
      store
        .snapshot()
        .visible.map((contact) => contact.domain)
        .sort()
    ).toEqual(['example.zzz', 'gmial.com'])
  })

  it('filtre les adresses génériques', () => {
    store.setFilter({ status: 'role' })
    expect(store.snapshot().visible.map((contact) => contact.email)).toEqual([
      'contact@example.org'
    ])
  })

  it('filtre par domaine avec comptage', () => {
    expect(store.snapshot().domains[0]).toEqual({ domain: 'example.org', count: 2 })
    store.setFilter({ domain: 'example.org' })
    expect(store.snapshot().visible).toHaveLength(2)
  })

  it('recherche sur le nom, l’adresse et la source', () => {
    store.setFilter({ query: 'martin' })
    expect(store.snapshot().visible).toHaveLength(1)
    store.setFilter({ query: 'gmial' })
    expect(store.snapshot().visible).toHaveLength(1)
  })

  it('combine recherche et filtre d’état', () => {
    store.setFilter({ query: 'example.org', status: 'valid' })
    expect(store.snapshot().visible).toHaveLength(2)
  })
})

describe('tri', () => {
  beforeEach(() => pasteAndExtract('Zoe <z@b.fr>, Alice <a@c.fr>, Bob <b@a.fr>'))

  it('trie par nom puis inverse', () => {
    store.toggleSort('name')
    expect(store.snapshot().visible.map((contact) => contact.name)).toEqual(['Alice', 'Bob', 'Zoe'])
    store.toggleSort('name')
    expect(store.snapshot().visible.map((contact) => contact.name)).toEqual(['Zoe', 'Bob', 'Alice'])
  })

  it('trie par domaine', () => {
    store.toggleSort('domain')
    expect(store.snapshot().visible.map((contact) => contact.domain)).toEqual([
      'a.fr',
      'b.fr',
      'c.fr'
    ])
  })
})

describe('sélection et cible d’export', () => {
  beforeEach(() => pasteAndExtract('a@x.fr, b@x.fr, c@y.fr'))

  it('vise le visible quand rien n’est sélectionné', () => {
    store.setFilter({ domain: 'x.fr' })
    expect(store.targetContacts()).toHaveLength(2)
  })

  it('vise la sélection quand elle existe', () => {
    const first = store.snapshot().contacts[0]
    store.toggleSelection(first.id)
    expect(store.targetContacts()).toEqual([expect.objectContaining({ id: first.id })])
  })

  it('sélectionne tout le visible seulement', () => {
    store.setFilter({ domain: 'y.fr' })
    store.setSelectionForVisible(true)
    expect(store.snapshot().selection.size).toBe(1)
  })
})

describe('modifications', () => {
  it('revalide après édition d’une adresse', () => {
    pasteAndExtract('a@gmial.com')
    const id = store.snapshot().contacts[0].id
    store.update(id, { email: 'a@gmail.com' })
    expect(store.snapshot().contacts[0].status).toBe('valid')
  })

  it('recalcule prénom et nom après édition du nom', () => {
    pasteAndExtract('a@x.fr')
    const id = store.snapshot().contacts[0].id
    store.update(id, { name: 'Nwodim, Chinelo' })
    expect(store.snapshot().contacts[0]).toMatchObject({
      firstName: 'Chinelo',
      lastName: 'Nwodim'
    })
  })

  it('supprime une ligne et sa sélection', () => {
    pasteAndExtract('a@x.fr, b@x.fr')
    const id = store.snapshot().contacts[0].id
    store.toggleSelection(id)
    store.remove(id)
    expect(store.snapshot().counts.total).toBe(1)
    expect(store.snapshot().selection.size).toBe(0)
  })

  it('corrige toutes les fautes de domaine d’un coup', () => {
    pasteAndExtract('a@gmial.com, b@hotmial.com, c@example.org')
    expect(store.typoCount()).toBe(2)
    expect(store.applyAllTypoFixes()).toBe(2)
    expect(store.typoCount()).toBe(0)
    expect(store.snapshot().counts.valid).toBe(3)
  })

  it('normalise la casse sans toucher aux noms corrects', () => {
    pasteAndExtract('MAMADOU SYLLA <a@x.fr>, Alice Martin <b@x.fr>')
    expect(store.caseIssueCount()).toBe(1)
    expect(store.normalizeNames()).toBe(1)
    const names = store.snapshot().contacts.map((contact) => contact.name)
    expect(names).toContain('Mamadou Sylla')
    expect(names).toContain('Alice Martin')
  })

  it('déduit seulement les noms déductibles', () => {
    pasteAndExtract('alice.martin@x.fr, bintou92@example.com')
    expect(store.missingNameCount()).toBe(1)
    expect(store.fillMissingNames()).toBe(1)
    expect(store.snapshot().contacts.map((contact) => contact.name)).toEqual(['Alice Martin', ''])
  })
})

describe('quasi-doublons', () => {
  it('signale les alias sans les supprimer', () => {
    pasteAndExtract('alice@gmail.com, al.ice+asso@gmail.com')
    expect(store.snapshot().counts.total).toBe(2)
    expect(store.snapshot().nearDuplicateIds.size).toBe(2)
    store.setFilter({ status: 'near-dupes' })
    expect(store.snapshot().visible).toHaveLength(2)
  })
})

describe('performance', () => {
  const buildMany = (count: number) =>
    Array.from({ length: count }, (_, index) => ({
      name: `Contact Numero ${index}`,
      email: `contact${index}@domaine${index % 40}.org`
    }))

  it('filtre et trie 10 000 contacts sous 100 ms', () => {
    store.addImported(buildMany(10000))
    expect(store.snapshot().counts.total).toBe(10000)

    const started = performance.now()
    store.setFilter({ query: 'numero 9' })
    const filtered = store.visibleContacts()
    const searchMs = performance.now() - started

    const sortStarted = performance.now()
    store.toggleSort('name')
    store.visibleContacts()
    const sortMs = performance.now() - sortStarted

    expect(filtered.length).toBeGreaterThan(0)
    expect(searchMs).toBeLessThan(100)
    // Le tri complet doit rester dans un budget d'interaction acceptable.
    expect(sortMs).toBeLessThan(400)
  })
})
