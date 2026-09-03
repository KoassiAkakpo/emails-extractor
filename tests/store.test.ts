import { beforeEach, describe, expect, it } from 'vitest'
import { DEFAULT_PREFERENCES } from '../src/core/preferences'
import { LocalStore, type SyncStorage } from '../src/local-store'
import { memoryKv, type Kv } from '../src/platform/kv'

/** `localStorage` simulé : le vrai n'existe pas hors navigateur. */
class FakeStorage implements SyncStorage {
  readonly entries = new Map<string, string>()
  getItem(key: string): string | null {
    return this.entries.get(key) ?? null
  }
  setItem(key: string, value: string): void {
    this.entries.set(key, value)
  }
  removeItem(key: string): void {
    this.entries.delete(key)
  }
}

/** Stockage qui refuse tout, comme en navigation privée ou quota atteint. */
const hostileStorage = (): SyncStorage => ({
  getItem() {
    throw new DOMException('refusé')
  },
  setItem() {
    throw new DOMException('refusé')
  },
  removeItem() {
    throw new DOMException('refusé')
  }
})

const entry = {
  id: 'a',
  date: '2026-08-18T10:00:00.000Z',
  label: 'texte collé',
  contacts: [{ name: 'Alice', email: 'alice@example.org' }]
}

let storage: FakeStorage
let kv: Kv

beforeEach(() => {
  storage = new FakeStorage()
  kv = memoryKv()
})

describe('LocalStore — préférences', () => {
  it('démarre sur les valeurs par défaut quand rien n’est enregistré', () => {
    expect(new LocalStore(storage, kv).preferences).toEqual(DEFAULT_PREFERENCES)
  })

  it('ne bloque pas le démarrage sur une entrée corrompue', () => {
    storage.setItem('emails-extractor:preferences', '{ ceci n est pas du JSON')
    expect(new LocalStore(storage, kv).preferences).toEqual(DEFAULT_PREFERENCES)
  })

  it('écrit puis relit les préférences', () => {
    new LocalStore(storage, kv).setPreferences({ theme: 'dark', csvSeparator: ',' })
    expect(new LocalStore(storage, kv).preferences).toMatchObject({
      theme: 'dark',
      csvSeparator: ','
    })
  })

  it('valide un patch avant de le conserver', () => {
    const store = new LocalStore(storage, kv)
    store.setPreferences({ theme: 'arc-en-ciel' } as never)
    expect(store.preferences.theme).toBe('system')
  })

  it('fonctionne sans stockage du tout', () => {
    const store = new LocalStore(null, kv)
    expect(store.setPreferences({ theme: 'dark' }).theme).toBe('dark')
    expect(store.preferences.theme).toBe('dark')
  })

  it('ne jette pas quand le navigateur refuse le stockage', () => {
    const store = new LocalStore(hostileStorage(), kv)
    expect(store.preferences).toEqual(DEFAULT_PREFERENCES)
    expect(() => store.setPreferences({ theme: 'dark' })).not.toThrow()
    // La préférence vaut pour la session en cours, même sans persistance.
    expect(store.preferences.theme).toBe('dark')
  })
})

describe('LocalStore — historique', () => {
  it('conserve puis relit une entrée', async () => {
    await new LocalStore(storage, kv).addHistory(entry)
    const reloaded = await new LocalStore(storage, kv).getHistory()
    expect(reloaded[0]).toMatchObject({ id: 'a', count: 1, reloadable: true })
  })

  it('écarte les entrées abîmées à la relecture', async () => {
    await kv.write('history', [{ id: 'ok', date: '2026-01-01T00:00:00.000Z' }, 42, null])
    expect(await new LocalStore(storage, kv).getHistory()).toHaveLength(1)
  })

  it('supprime une entrée et vide tout', async () => {
    const store = new LocalStore(storage, kv)
    await store.addHistory(entry)
    await store.addHistory({ ...entry, id: 'b' })
    expect(await store.removeHistory('a')).toHaveLength(1)
    expect(await store.clearHistory()).toEqual([])
    expect(await new LocalStore(storage, kv).getHistory()).toEqual([])
  })

  it('borne l’historique à 20 entrées', async () => {
    const store = new LocalStore(storage, kv)
    for (let index = 0; index < 25; index++) {
      await store.addHistory({ ...entry, id: `e${index}` })
    }
    const history = await store.getHistory()
    expect(history).toHaveLength(20)
    expect(history[0].id).toBe('e24')
  })
})

describe('LocalStore — session', () => {
  const session = {
    text: 'Alice <alice@example.org>',
    contacts: [{ name: 'Alice', email: 'alice@example.org' }]
  }

  it('conserve puis restitue le travail en cours', async () => {
    await new LocalStore(storage, kv).saveSession(session)
    expect(await new LocalStore(storage, kv).getSession()).toEqual(session)
  })

  it('ne conserve pas la source des contacts', async () => {
    const store = new LocalStore(storage, kv)
    await store.saveSession({
      text: 'x',
      contacts: [{ name: 'A', email: 'a@x.fr', source: 'l.eml' }]
    })
    expect((await store.getSession())?.contacts[0]).toEqual({ name: 'A', email: 'a@x.fr' })
  })

  it('efface la session sur demande', async () => {
    const store = new LocalStore(storage, kv)
    await store.saveSession(session)
    await store.saveSession(null)
    expect(await store.getSession()).toBeNull()
  })

  it('n’écrit ni ne relit rien quand la restauration est désactivée', async () => {
    const store = new LocalStore(storage, kv)
    await store.saveSession(session)
    store.setPreferences({ restoreSession: false })
    expect(await store.getSession()).toBeNull()

    // La préférence coupe aussi l'écriture : rien ne s'accumule en silence.
    await store.saveSession({ text: 'écrit alors que c’était interdit', contacts: [] })
    store.setPreferences({ restoreSession: true })
    expect(await store.getSession()).toEqual(session)
  })
})

describe('LocalStore — effacement complet', () => {
  it('efface préférences, historique et session', async () => {
    const store = new LocalStore(storage, kv)
    store.setPreferences({ theme: 'dark' })
    await store.addHistory(entry)
    await store.saveSession({ text: 'x', contacts: [] })

    await store.clearEverything()

    expect(store.preferences).toEqual(DEFAULT_PREFERENCES)
    expect(await store.getHistory()).toEqual([])
    expect(await store.getSession()).toBeNull()
    // Rien ne doit repousser après un rechargement de page.
    const reloaded = new LocalStore(storage, kv)
    expect(reloaded.preferences).toEqual(DEFAULT_PREFERENCES)
    expect(await reloaded.getHistory()).toEqual([])
  })
})
