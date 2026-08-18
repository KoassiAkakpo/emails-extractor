import { describe, expect, it } from 'vitest'
import {
  addHistoryEntry,
  MAX_HISTORY_ENTRIES,
  MAX_RELOADABLE_CONTACTS,
  readHistory,
  removeHistoryEntry,
  type HistoryEntry
} from '../src/shared/history'

const entry = (id: string, count = 2) => ({
  id,
  date: '2026-08-18T10:00:00.000Z',
  label: 'texte collé',
  contacts: Array.from({ length: count }, (_, index) => ({
    name: `Contact ${index}`,
    email: `c${index}@x.fr`
  }))
})

describe('addHistoryEntry', () => {
  it('ajoute en tête', () => {
    const history = addHistoryEntry(addHistoryEntry([], entry('a')), entry('b'))
    expect(history.map((item) => item.id)).toEqual(['b', 'a'])
  })

  it('borne la taille de l’historique', () => {
    let history: HistoryEntry[] = []
    for (let index = 0; index < MAX_HISTORY_ENTRIES + 5; index++) {
      history = addHistoryEntry(history, entry(`e${index}`))
    }
    expect(history).toHaveLength(MAX_HISTORY_ENTRIES)
    expect(history[0].id).toBe(`e${MAX_HISTORY_ENTRIES + 4}`)
  })

  it('remplace une entrée de même identifiant', () => {
    const history = addHistoryEntry(addHistoryEntry([], entry('a')), entry('a', 5))
    expect(history).toHaveLength(1)
    expect(history[0].count).toBe(5)
  })

  it('ne conserve que le nom et l’adresse', () => {
    const history = addHistoryEntry([], {
      ...entry('a', 1),
      contacts: [{ name: 'Alice', email: 'a@x.fr', source: 'liste.eml' }]
    })
    expect(history[0].contacts[0]).toEqual({ name: 'Alice', email: 'a@x.fr' })
  })

  it('garde la trace d’une extraction trop volumineuse sans ses contacts', () => {
    const history = addHistoryEntry([], entry('gros', MAX_RELOADABLE_CONTACTS + 1))
    expect(history[0].count).toBe(MAX_RELOADABLE_CONTACTS + 1)
    expect(history[0].reloadable).toBe(false)
    expect(history[0].contacts).toEqual([])
  })
})

describe('removeHistoryEntry', () => {
  it('retire l’entrée demandée', () => {
    const history = addHistoryEntry(addHistoryEntry([], entry('a')), entry('b'))
    expect(removeHistoryEntry(history, 'a').map((item) => item.id)).toEqual(['b'])
  })

  it('reste sans effet sur un identifiant absent', () => {
    const history = addHistoryEntry([], entry('a'))
    expect(removeHistoryEntry(history, 'zzz')).toHaveLength(1)
  })
})

describe('readHistory', () => {
  it('renvoie une liste vide pour un contenu invalide', () => {
    expect(readHistory(null)).toEqual([])
    expect(readHistory({ nope: true })).toEqual([])
  })

  it('écarte les entrées sans identifiant ni date, et garde les valides', () => {
    const result = readHistory([{ label: 'orpheline' }, { id: 'x' }, entry('a')])
    expect(result.map((item) => item.id)).toEqual(['a'])
  })

  it('relit une entrée écrite par addHistoryEntry', () => {
    const written = addHistoryEntry([], entry('a'))
    expect(readHistory(JSON.parse(JSON.stringify(written)))).toEqual(written)
  })

  it('marque non rechargeable une entrée dont les contacts ont disparu', () => {
    const raw = [{ id: 'a', date: '2026-01-01T00:00:00Z', reloadable: true, contacts: [] }]
    expect(readHistory(raw)[0].reloadable).toBe(false)
  })
})
