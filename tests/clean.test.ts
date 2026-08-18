import { describe, expect, it } from 'vitest'
import { cleanName } from '../src/renderer/core/clean'

describe('cleanName', () => {
  it('retire les préfixes d’en-tête FR et EN', () => {
    expect(cleanName('From: Léopold Adjovi ', 'l.adjovi@example.org')).toBe('Léopold Adjovi')
    expect(cleanName('À: Marie Dupont', 'm@x.fr')).toBe('Marie Dupont')
    expect(cleanName('Cc: Paul', 'p@x.fr')).toBe('Paul')
  })

  it('retire les organisations entre crochets et parenthèses', () => {
    expect(cleanName('Odile NDIAYE [INSTITUT] ', 'o.ndiaye@institut.example.org')).toBe(
      'Odile NDIAYE'
    )
    expect(cleanName('kndioum [MESSAGERIE]', 'k.ndioum@example.com')).toBe('kndioum')
    expect(cleanName('Jean Martin (Direction)', 'jm@x.fr')).toBe('Jean Martin')
  })

  it('retire les guillemets et la ponctuation de bord', () => {
    expect(cleanName('"Jean Martin",', 'jm@x.fr')).toBe('Jean Martin')
    expect(cleanName('  ,; Jean Martin ;  ', 'jm@x.fr')).toBe('Jean Martin')
  })

  it('renvoie une chaîne vide quand le nom répète l’email', () => {
    expect(cleanName('kofi.asante@example.org ', 'kofi.asante@example.org')).toBe('')
    expect(cleanName('KOFI.ASANTE@EXAMPLE.ORG', 'kofi.asante@example.org')).toBe('')
  })

  it('renvoie une chaîne vide quand il ne reste rien', () => {
    expect(cleanName('', 'a@b.fr')).toBe('')
    expect(cleanName('   [x]  ', 'a@b.fr')).toBe('')
  })
})
