import { describe, expect, it } from 'vitest'
import { dedupeContacts } from '../src/renderer/core/dedupe'
import { extractContacts } from '../src/renderer/core/extract'
import { EXAMPLE } from '../src/renderer/core/example'

describe('dedupeContacts', () => {
  it('supprime les doublons en ignorant la casse', () => {
    const result = dedupeContacts([
      { name: 'Alice', email: 'alice@x.org' },
      { name: 'Alice', email: 'ALICE@X.ORG' }
    ])
    expect(result.contacts).toHaveLength(1)
    expect(result.duplicatesRemoved).toBe(1)
  })

  it('récupère le nom porté par un doublon ultérieur', () => {
    const result = dedupeContacts([
      { name: '', email: 'alice@x.org' },
      { name: 'Alice Martin', email: 'alice@x.org' }
    ])
    expect(result.contacts[0].name).toBe('Alice Martin')
  })

  it('ne remplace pas un nom déjà présent', () => {
    const result = dedupeContacts([
      { name: 'Alice Martin', email: 'alice@x.org' },
      { name: 'A. M.', email: 'alice@x.org' }
    ])
    expect(result.contacts[0].name).toBe('Alice Martin')
  })

  it('conserve l’ordre d’apparition', () => {
    const result = dedupeContacts([
      { name: '', email: 'b@x.fr' },
      { name: '', email: 'a@x.fr' },
      { name: '', email: 'b@x.fr' }
    ])
    expect(result.contacts.map((c) => c.email)).toEqual(['b@x.fr', 'a@x.fr'])
  })

  it('ne mute pas la liste d’entrée', () => {
    const input = [
      { name: '', email: 'a@x.fr' },
      { name: 'Alice', email: 'a@x.fr' }
    ]
    dedupeContacts(input)
    expect(input[0].name).toBe('')
  })

  it('donne un total stable sur la fixture du prototype', () => {
    const result = dedupeContacts(extractContacts(EXAMPLE))
    // L’extraction ne produit déjà aucun doublon sur cet exemple : le
    // dédoublonnage doit donc être neutre, pas seulement « à peu près ».
    expect(result.contacts).toHaveLength(70)
    expect(result.duplicatesRemoved).toBe(0)
  })
})
