import { describe, expect, it } from 'vitest'
import {
  nameFromLocalPart,
  needsCaseNormalization,
  normalizeNameCase,
  splitName
} from '../src/renderer/core/names'

describe('splitName', () => {
  it('sépare « Prénom Nom »', () => {
    expect(splitName('Alice Martin')).toEqual({ firstName: 'Alice', lastName: 'Martin' })
  })

  it('traite les capitales comme le nom de famille', () => {
    expect(splitName('BAKO-TANOH Aline')).toEqual({
      firstName: 'Aline',
      lastName: 'BAKO-TANOH'
    })
    expect(splitName('Awa Marie NDIAYE')).toEqual({
      firstName: 'Awa Marie',
      lastName: 'NDIAYE'
    })
  })

  it('se rabat sur « Prénom Nom » quand tout est en capitales', () => {
    // Rien ne distingue les deux jetons : on applique la convention courante
    // plutôt que d'inventer une règle.
    expect(splitName('MAMADOU SYLLA')).toEqual({ firstName: 'MAMADOU', lastName: 'SYLLA' })
  })

  it('traite la forme « Nom, Prénom »', () => {
    expect(splitName('Nwodim, Chinelo')).toEqual({ firstName: 'Chinelo', lastName: 'Nwodim' })
  })

  it('rattache les particules au nom de famille', () => {
    expect(splitName('Jean de La Fontaine')).toEqual({
      firstName: 'Jean',
      lastName: 'de La Fontaine'
    })
    expect(splitName('Marie van der Berg')).toEqual({
      firstName: 'Marie',
      lastName: 'van der Berg'
    })
  })

  it('met un jeton unique dans le nom de famille', () => {
    expect(splitName('Madiba')).toEqual({ firstName: '', lastName: 'Madiba' })
  })

  it('renvoie deux chaînes vides pour un nom absent', () => {
    expect(splitName('')).toEqual({ firstName: '', lastName: '' })
    expect(splitName('   ')).toEqual({ firstName: '', lastName: '' })
  })
})

describe('normalizeNameCase', () => {
  it('normalise les capitales', () => {
    expect(normalizeNameCase('MAMADOU SYLLA')).toBe('Mamadou Sylla')
  })

  it('respecte traits d’union et apostrophes', () => {
    expect(normalizeNameCase('jean-pierre o’brien')).toBe('Jean-Pierre O’brien')
    expect(normalizeNameCase("JEAN-PIERRE O'BRIEN")).toBe("Jean-Pierre O'Brien")
  })

  it('garde les particules en minuscules', () => {
    expect(normalizeNameCase('JEAN DE LA FONTAINE')).toBe('Jean de la Fontaine')
  })

  it('conserve les accents', () => {
    expect(normalizeNameCase('MARIE-HÉLÈNE DUPONT')).toBe('Marie-Hélène Dupont')
  })
})

describe('needsCaseNormalization', () => {
  it('détecte les noms tout en capitales ou tout en minuscules', () => {
    expect(needsCaseNormalization('MAMADOU SYLLA')).toBe(true)
    expect(needsCaseNormalization('sylvie mbaye')).toBe(true)
  })

  it('laisse tranquille un nom déjà correct', () => {
    expect(needsCaseNormalization('Alice Martin')).toBe(false)
  })
})

describe('nameFromLocalPart', () => {
  it('déduit un nom depuis une partie locale structurée', () => {
    expect(nameFromLocalPart('alice.martin@example.com')).toBe('Alice Martin')
    expect(nameFromLocalPart('jean_pierre_dupont@example.com')).toBe('Jean Pierre Dupont')
  })

  it('retire les chiffres', () => {
    expect(nameFromLocalPart('alice.martin92@example.com')).toBe('Alice Martin')
  })

  it('ne devine rien quand la partie locale est opaque', () => {
    expect(nameFromLocalPart('bintou92@example.com')).toBe('')
    expect(nameFromLocalPart('x1@example.com')).toBe('')
  })
})
