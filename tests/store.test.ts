import { mkdtempSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { addHistoryEntry } from '../src/shared/history'
import { DEFAULT_PREFERENCES } from '../src/shared/preferences'
import { PersistentStore, storeFilePath } from '../src/main/store'

const newPath = (): string => join(mkdtempSync(join(tmpdir(), 'store-')), 'preferences.json')

describe('PersistentStore', () => {
  it('démarre sur les valeurs par défaut quand le fichier n’existe pas', async () => {
    const store = new PersistentStore(newPath(), 0)
    await store.load()
    expect(store.preferences).toEqual(DEFAULT_PREFERENCES)
    expect(store.history).toEqual([])
    expect(store.session).toBeNull()
  })

  it('ne bloque pas le démarrage sur un fichier corrompu', async () => {
    const path = newPath()
    writeFileSync(path, '{ ceci n est pas du JSON')
    const store = new PersistentStore(path, 0)
    await store.load()
    expect(store.preferences).toEqual(DEFAULT_PREFERENCES)
  })

  it('écrit puis relit les préférences', async () => {
    const path = newPath()
    const store = new PersistentStore(path, 0)
    await store.load()
    store.setPreferences({ theme: 'dark', csvSeparator: ',' })
    await store.flush()

    const reloaded = new PersistentStore(path, 0)
    await reloaded.load()
    expect(reloaded.preferences).toMatchObject({ theme: 'dark', csvSeparator: ',' })
  })

  it('valide les préférences reçues avant de les conserver', async () => {
    const store = new PersistentStore(newPath(), 0)
    await store.load()
    // Un patch venu du renderer ne doit pas pouvoir écrire n'importe quoi.
    store.setPreferences({ theme: 'arc-en-ciel' } as never)
    expect(store.preferences.theme).toBe('system')
  })

  it('conserve l’historique et la session', async () => {
    const path = newPath()
    const store = new PersistentStore(path, 0)
    await store.load()
    store.setHistory(
      addHistoryEntry([], {
        id: 'a',
        date: '2026-08-18T10:00:00.000Z',
        label: 'texte collé',
        contacts: [{ name: 'Alice', email: 'alice@example.org' }]
      })
    )
    store.setSession({
      text: 'Alice <alice@example.org>',
      contacts: [{ name: 'Alice', email: 'alice@example.org' }]
    })
    await store.flush()

    const reloaded = new PersistentStore(path, 0)
    await reloaded.load()
    expect(reloaded.history[0]).toMatchObject({ id: 'a', count: 1, reloadable: true })
    expect(reloaded.session).toEqual({
      text: 'Alice <alice@example.org>',
      contacts: [{ name: 'Alice', email: 'alice@example.org' }]
    })
  })

  it('ne conserve pas la source des contacts en session', async () => {
    const path = newPath()
    const store = new PersistentStore(path, 0)
    await store.load()
    store.setSession({ text: '', contacts: [{ name: 'A', email: 'a@x.fr', source: 'liste.eml' }] })
    await store.flush()
    expect(store.session?.contacts[0]).toEqual({ name: 'A', email: 'a@x.fr' })
  })

  it('efface la session sur demande', async () => {
    const path = newPath()
    const store = new PersistentStore(path, 0)
    await store.load()
    store.setSession({ text: 'x', contacts: [] })
    store.setSession(null)
    await store.flush()
    const reloaded = new PersistentStore(path, 0)
    await reloaded.load()
    expect(reloaded.session).toBeNull()
  })

  it('regroupe les écritures rapprochées', async () => {
    const path = newPath()
    const store = new PersistentStore(path, 30)
    await store.load()
    store.setPreferences({ theme: 'dark' })
    store.setPreferences({ theme: 'light' })
    store.setPreferences({ theme: 'dark' })
    // Rien n'est encore écrit tant que le délai n'est pas écoulé.
    expect(existsSync(path)).toBe(false)
    await store.flush()
    expect(JSON.parse(readFileSync(path, 'utf8')).preferences.theme).toBe('dark')
  })

  it('ne laisse pas de fichier temporaire derrière lui', async () => {
    const path = newPath()
    const store = new PersistentStore(path, 0)
    await store.load()
    store.setPreferences({ theme: 'dark' })
    await store.flush()
    expect(existsSync(`${path}.tmp`)).toBe(false)
  })

  it('ne jette pas quand le dossier est inaccessible', async () => {
    // Un fichier ordinaire tient lieu de dossier parent : l'écriture échoue sur
    // les trois plateformes, sans dépendre d'un chemin système particulier.
    const obstacle = newPath()
    writeFileSync(obstacle, 'pas un dossier')
    const store = new PersistentStore(join(obstacle, 'preferences.json'), 0)
    await store.load()
    store.setPreferences({ theme: 'dark' })
    await expect(store.flush()).resolves.toBeUndefined()
  })

  it('compose le chemin dans le dossier de données', () => {
    // `join` produit « \ » sous Windows : on vérifie la composition, pas le
    // séparateur.
    const directory = join('donnees', 'Emails Extractor')
    const path = storeFilePath(directory)
    expect(basename(path)).toBe('preferences.json')
    expect(dirname(path)).toBe(directory)
  })
})
