import { describe, expect, it } from 'vitest'
import { extractContacts } from '../src/renderer/core/extract'
import { EXAMPLE } from '../src/renderer/core/example'

describe('extractContacts — paires « Nom <email> »', () => {
  it('extrait une paire simple', () => {
    expect(extractContacts('Léopold Adjovi <l.adjovi@example.org>')).toEqual([
      { name: 'Léopold Adjovi', email: 'l.adjovi@example.org' }
    ])
  })

  it('sépare correctement une liste séparée par des virgules', () => {
    const list = extractContacts(
      'MAMADOU SYLLA <m.sylla@example.net>, sylvie mbaye <s.mbaye@example.org>,'
    )
    expect(list).toEqual([
      { name: 'MAMADOU SYLLA', email: 'm.sylla@example.net' },
      { name: 'sylvie mbaye', email: 's.mbaye@example.org' }
    ])
  })

  it('gère les en-têtes multi-lignes From/To/Cc', () => {
    const text = [
      'From: Alice <alice@x.org>',
      'To: Bob <bob@y.fr>',
      'Cc: Carol <carol@z.com>'
    ].join('\n')
    expect(extractContacts(text).map((c) => c.name)).toEqual(['Alice', 'Bob', 'Carol'])
  })

  it('nettoie la ponctuation collée à l’adresse', () => {
    expect(extractContacts('Jean <jean@x.fr,>')[0].email).toBe('jean@x.fr')
  })
})

describe('extractContacts — adresses nues', () => {
  it('extrait une adresse sans nom', () => {
    expect(extractContacts('Merci de contacter contact@reseau.example.org avant lundi.')).toEqual([
      { name: '', email: 'contact@reseau.example.org' }
    ])
  })

  it('ne compte pas deux fois une adresse déjà prise dans une paire', () => {
    const list = extractContacts('Alice <alice@x.org>')
    expect(list).toHaveLength(1)
  })

  it('mélange paires et adresses nues sans doublon', () => {
    const list = extractContacts('Alice <alice@x.org> et aussi bob@y.fr')
    expect(list).toEqual([
      { name: 'Alice', email: 'alice@x.org' },
      { name: '', email: 'bob@y.fr' }
    ])
  })
})

describe('extractContacts — faux positifs', () => {
  it('ignore un numéro de version', () => {
    expect(extractContacts('mise à jour 1.2@3.4 disponible')).toEqual([])
  })

  it('ignore une mention sociale seule', () => {
    expect(extractContacts('cf @equipe pour la suite')).toEqual([])
  })

  it('ignore une adresse sans TLD', () => {
    expect(extractContacts('utilisateur@localhost')).toEqual([])
  })
})

describe('extractContacts — fixture de non-régression', () => {
  const list = extractContacts(EXAMPLE)

  it('extrait le nombre de contacts attendu', () => {
    // L’exemple contient 70 adresses distinctes, toutes sous la forme
    // « Nom <email> » (1 dans From:, 69 dans To:).
    expect(list).toHaveLength(70)
  })

  it('ne double aucune adresse alors que 12 libellés répètent leur email', () => {
    const emails = list.map((c) => c.email.toLowerCase())
    expect(new Set(emails).size).toBe(emails.length)
  })

  it('n’extrait que des adresses plausibles', () => {
    for (const contact of list) {
      expect(contact.email).toMatch(/^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/)
    }
  })

  it('conserve les noms des entrées nommées', () => {
    const byEmail = new Map(list.map((c) => [c.email, c.name]))
    expect(byEmail.get('l.adjovi@example.org')).toBe('Léopold Adjovi')
    expect(byEmail.get('o.ndiaye@institut.example.org')).toBe('Odile NDIAYE')
    expect(byEmail.get('k.mensah@example.org')).toBe('Kwame Mensah')
  })

  it('laisse le nom vide quand le libellé répétait l’adresse', () => {
    const byEmail = new Map(list.map((c) => [c.email, c.name]))
    expect(byEmail.get('kofi.asante@example.org')).toBe('')
  })

  it('documente le cas d’une parenthèse non fermée dans le nom', () => {
    // « Nwodim, Chinelo (Conseil regional <…> » : la parenthèse n’étant jamais
    // refermée, seul le caractère est retiré, pas le contenu. La virgule coupe
    // par ailleurs le libellé, donc le nom de famille est perdu. Comportement
    // hérité du prototype, conservé sciemment.
    const byEmail = new Map(list.map((c) => [c.email, c.name]))
    expect(byEmail.get('c.nwodim@example.net')).toBe('Chinelo Conseil regional')
  })
})
