/**
 * Stockage clé/valeur asynchrone, pour ce qui est trop gros pour `localStorage`.
 *
 * L'historique peut porter 20 extractions de 5 000 contacts : plusieurs mégaoctets,
 * là où `localStorage` plafonne autour de 5 Mo pour tout l'origine. IndexedDB n'a
 * pas cette limite et accepte les objets sans passer par JSON.
 */
export type Kv = {
  read(key: string): Promise<unknown>
  write(key: string, value: unknown): Promise<void>
  clear(): Promise<void>
}

/** Repli quand IndexedDB est indisponible, et support des tests. */
export function memoryKv(): Kv {
  const map = new Map<string, unknown>()
  return {
    async read(key) {
      return map.get(key)
    },
    async write(key, value) {
      map.set(key, value)
    },
    async clear() {
      map.clear()
    }
  }
}

const STORE = 'data'

const asPromise = <T>(request: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('IndexedDB'))
  })

/**
 * Stockage IndexedDB, dégradé en mémoire au premier échec.
 *
 * En navigation privée, avec les données de site bloquées ou dans une iframe
 * tierce, `indexedDB.open` échoue ou n'aboutit jamais. L'application doit rester
 * utilisable dans ce cas : seule la persistance est perdue, et le seul effet
 * visible est un historique vide au rechargement.
 */
export function browserKv(dbName = 'emails-extractor'): Kv {
  const fallback = memoryKv()
  let database: Promise<IDBDatabase> | null = null
  let degraded = false

  const open = (): Promise<IDBDatabase> => {
    if (!database) {
      database = new Promise((resolve, reject) => {
        const request = indexedDB.open(dbName, 1)
        request.onupgradeneeded = () => {
          if (!request.result.objectStoreNames.contains(STORE)) {
            request.result.createObjectStore(STORE)
          }
        }
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error ?? new Error('IndexedDB'))
        request.onblocked = () => reject(new Error('IndexedDB bloqué'))
      })
    }
    return database
  }

  const transact = async <T>(
    mode: IDBTransactionMode,
    run: (store: IDBObjectStore) => IDBRequest<T>
  ): Promise<T> => {
    const db = await open()
    return asPromise(run(db.transaction(STORE, mode).objectStore(STORE)))
  }

  return {
    async read(key) {
      if (degraded) return fallback.read(key)
      try {
        return await transact('readonly', (store) => store.get(key))
      } catch {
        degraded = true
        return fallback.read(key)
      }
    },
    async write(key, value) {
      if (degraded) return fallback.write(key, value)
      try {
        await transact('readwrite', (store) => store.put(value, key))
      } catch {
        degraded = true
        await fallback.write(key, value)
      }
    },
    async clear() {
      await fallback.clear()
      if (degraded) return
      try {
        await transact('readwrite', (store) => store.clear())
      } catch {
        degraded = true
      }
    }
  }
}
