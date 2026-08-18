import { describe, expect, it } from 'vitest'
import {
  domainOf,
  editDistance,
  inspectEmail,
  isRoleAddress,
  isSyntaxValid,
  localPartOf,
  suggestDomain
} from '../src/renderer/core/validate'

describe('isSyntaxValid', () => {
  it('accepte les formes courantes', () => {
    for (const email of [
      'alice@example.com',
      'jean-pierre.martin@sous.domaine.fr',
      'a+tag@gmail.com',
      "o'brien@example.org",
      'x@y.io'
    ]) {
      expect(isSyntaxValid(email), email).toBe(true)
    }
  })

  it('refuse les formes invalides que la regex d’extraction laisserait passer', () => {
    for (const email of [
      'sans-arobase.fr',
      '@example.com',
      'alice@',
      'alice@localhost',
      'alice@@example.com',
      'alice..martin@example.com',
      '.alice@example.com',
      'alice@example..com',
      'alice@-example.com',
      'alice@example.c',
      'alice@example.123'
    ]) {
      expect(isSyntaxValid(email), email).toBe(false)
    }
  })

  it('refuse une partie locale ou une adresse trop longue', () => {
    expect(isSyntaxValid('a'.repeat(65) + '@example.com')).toBe(false)
    expect(isSyntaxValid('a@' + 'b'.repeat(250) + '.com')).toBe(false)
  })
})

describe('domainOf / localPartOf', () => {
  it('découpe sur le dernier arobase', () => {
    expect(domainOf('Alice@Example.COM')).toBe('example.com')
    expect(localPartOf('alice@example.com')).toBe('alice')
  })
})

describe('editDistance', () => {
  it('compte une transposition pour une seule édition', () => {
    expect(editDistance('gmial', 'gmail')).toBe(1)
  })

  it('renvoie 0 pour deux chaînes identiques', () => {
    expect(editDistance('gmail.com', 'gmail.com')).toBe(0)
  })

  it('s’arrête au-delà de la limite', () => {
    expect(editDistance('abc', 'abcdefgh', 2)).toBeGreaterThan(2)
  })
})

describe('suggestDomain', () => {
  it('corrige les fautes de frappe fréquentes', () => {
    expect(suggestDomain('gmial.com')).toBe('gmail.com')
    expect(suggestDomain('gmail.co')).toBe('gmail.com')
    expect(suggestDomain('hotmial.com')).toBe('hotmail.com')
    expect(suggestDomain('yahho.fr')).toBe('yahoo.fr')
  })

  it('ne propose rien pour un domaine grand public correct', () => {
    for (const domain of ['gmail.com', 'yahoo.fr', 'hotmail.fr', 'orange.fr', 'icloud.com']) {
      expect(suggestDomain(domain), domain).toBeNull()
    }
  })

  it('ne touche pas aux domaines institutionnels', () => {
    // Un domaine d'organisation n'est jamais « corrigé » vers un domaine grand
    // public : la suggestion ne se déclenche qu'à distance 1 d'un domaine connu.
    for (const domain of [
      'institut.example.org',
      'agence.example.net',
      'reseau.example.com',
      'ministere.example.org'
    ]) {
      expect(suggestDomain(domain), domain).toBeNull()
    }
  })
})

describe('isRoleAddress', () => {
  it('reconnaît les adresses de fonction', () => {
    expect(isRoleAddress('contact@example.com')).toBe(true)
    expect(isRoleAddress('no-reply@example.com')).toBe(true)
    expect(isRoleAddress('SECRETARIAT@example.com')).toBe(true)
  })

  it('laisse passer une adresse nominative', () => {
    expect(isRoleAddress('alice.martin@example.com')).toBe(false)
  })
})

describe('inspectEmail', () => {
  it('classe une adresse ordinaire comme valide', () => {
    expect(inspectEmail('alice.martin@example.org')).toEqual({ status: 'valid', issues: [] })
  })

  it('classe une adresse mal formée comme invalide', () => {
    const result = inspectEmail('alice@localhost')
    expect(result.status).toBe('invalid')
    expect(result.issues).toEqual([{ type: 'syntax' }])
  })

  it('signale une faute de frappe sans invalider', () => {
    const result = inspectEmail('alice@gmial.com')
    expect(result.status).toBe('doubtful')
    expect(result.issues).toEqual([{ type: 'domain-typo', suggestion: 'gmail.com' }])
  })

  it('signale une extension inconnue', () => {
    const result = inspectEmail('alice@example.zzz')
    expect(result.status).toBe('doubtful')
    expect(result.issues.map((issue) => issue.type)).toContain('tld-unknown')
  })

  it('marque une adresse de fonction sans la rendre douteuse', () => {
    const result = inspectEmail('contact@example.org')
    expect(result.status).toBe('valid')
    expect(result.issues).toEqual([{ type: 'role' }])
  })
})
