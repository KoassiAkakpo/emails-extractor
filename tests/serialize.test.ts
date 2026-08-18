import { describe, expect, it } from 'vitest'
import { toCsv, toTsv } from '../src/renderer/core/serialize'

const contacts = [
  { name: 'Alice Martin', email: 'alice@x.org' },
  { name: '', email: 'bob@y.fr' }
]

describe('toTsv', () => {
  it('produit un en-tête et une ligne par contact', () => {
    expect(toTsv(contacts)).toBe('Nom complet\tEmail\nAlice Martin\talice@x.org\n\tbob@y.fr')
  })
})

describe('toCsv', () => {
  it('entoure chaque champ de guillemets, en-tête comprise', () => {
    expect(toCsv(contacts)).toBe(
      '"Nom complet","Email"\n"Alice Martin","alice@x.org"\n"","bob@y.fr"'
    )
  })

  it('double les guillemets internes', () => {
    expect(toCsv([{ name: 'Jean "Jojo" Martin', email: 'j@x.fr' }])).toContain(
      '"Jean ""Jojo"" Martin"'
    )
  })

  it('neutralise une virgule dans le nom', () => {
    expect(toCsv([{ name: 'Martin, Jean', email: 'j@x.fr' }])).toContain('"Martin, Jean"')
  })
})
