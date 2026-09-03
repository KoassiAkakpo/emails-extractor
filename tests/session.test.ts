import { describe, expect, it } from 'vitest'
import {
  boundSession,
  MAX_SESSION_CONTACTS,
  MAX_SESSION_TEXT,
  readSession
} from '../src/core/session'

describe('boundSession', () => {
  it('laisse passer une session ordinaire', () => {
    expect(boundSession({ text: 'Alice <alice@example.org>', contacts: [] })).toEqual({
      text: 'Alice <alice@example.org>',
      contacts: []
    })
  })

  it('tronque un texte démesuré', () => {
    const bounded = boundSession({ text: 'a'.repeat(MAX_SESSION_TEXT + 500), contacts: [] })
    expect(bounded?.text).toHaveLength(MAX_SESSION_TEXT)
  })

  it('tronque une liste démesurée', () => {
    const contacts = Array.from({ length: MAX_SESSION_CONTACTS + 10 }, (_, index) => ({
      name: `Contact ${index}`,
      email: `c${index}@example.org`
    }))
    expect(boundSession({ text: '', contacts })?.contacts).toHaveLength(MAX_SESSION_CONTACTS)
  })

  it('ne conserve que nom et adresse', () => {
    const bounded = boundSession({
      text: '',
      contacts: [{ name: 'A', email: 'a@example.org', source: 'liste.eml' }]
    })
    expect(bounded?.contacts[0]).toEqual({ name: 'A', email: 'a@example.org' })
  })

  it('rend null pour une absence de session', () => {
    expect(boundSession(null)).toBeNull()
  })
})

describe('readSession', () => {
  it('relit une session valide', () => {
    expect(readSession({ text: 'x', contacts: [{ name: 'A', email: 'a@example.org' }] })).toEqual({
      text: 'x',
      contacts: [{ name: 'A', email: 'a@example.org' }]
    })
  })

  it('écarte ce qui n’est pas une session', () => {
    expect(readSession(undefined)).toBeNull()
    expect(readSession('cassé')).toBeNull()
    expect(readSession(42)).toBeNull()
    expect(readSession([])).toBeNull()
  })

  it('considère une session vide comme absente', () => {
    expect(readSession({ text: '', contacts: [] })).toBeNull()
  })

  it('écarte les contacts abîmés sans perdre les autres', () => {
    const session = readSession({
      text: 'x',
      contacts: [{ name: 'A', email: 'a@example.org' }, { email: 'sans-nom@example.org' }, null, 7]
    })
    expect(session?.contacts).toEqual([{ name: 'A', email: 'a@example.org' }])
  })

  it('survit à un champ texte du mauvais type', () => {
    expect(readSession({ text: 12, contacts: [{ name: 'A', email: 'a@example.org' }] })).toEqual({
      text: '',
      contacts: [{ name: 'A', email: 'a@example.org' }]
    })
  })
})
