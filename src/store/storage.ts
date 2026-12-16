/**
 * Persistence layer.
 *
 * The app talks only to the `StorageAdapter` interface. Today the data lives in
 * IndexedDB (falling back to localStorage), so everything works offline.
 *
 * To add cloud sync later (Supabase / Firebase):
 *   1. Implement `StorageAdapter` (e.g. `SupabaseAdapter`) — every collection in
 *      `AppData` is an array of records with a stable `id` and `updatedAt`, which maps
 *      1:1 onto tables / Firestore collections. Money is integer cents (bigint/int8).
 *   2. Keep IndexedDB as the local cache: load locally first, then pull remote changes
 *      newer than the last sync and merge by `updatedAt` (last write wins per record).
 *   3. Swap `export const storage = ...` below, or compose: `new SyncedAdapter(local, remote)`.
 */
import { del, get, set } from 'idb-keyval'
import type { AppData } from '../lib/types'

export interface StorageAdapter {
  load(): Promise<AppData | null>
  save(data: AppData): Promise<void>
  clear(): Promise<void>
}

const KEY = 'pocketwise:data:v1'

class IndexedDBAdapter implements StorageAdapter {
  async load() {
    return ((await get(KEY)) as AppData | undefined) ?? null
  }
  async save(data: AppData) {
    await set(KEY, data)
  }
  async clear() {
    await del(KEY)
  }
}

class LocalStorageAdapter implements StorageAdapter {
  async load() {
    const raw = localStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as AppData) : null
  }
  async save(data: AppData) {
    localStorage.setItem(KEY, JSON.stringify(data))
  }
  async clear() {
    localStorage.removeItem(KEY)
  }
}

/** Uses IndexedDB when it is available and working, otherwise localStorage. */
class AutoAdapter implements StorageAdapter {
  private impl: StorageAdapter | null = null
  private async pick(): Promise<StorageAdapter> {
    if (this.impl) return this.impl
    try {
      if (typeof indexedDB === 'undefined') throw new Error('no idb')
      const idb = new IndexedDBAdapter()
      await idb.load()
      this.impl = idb
    } catch {
      this.impl = new LocalStorageAdapter()
    }
    return this.impl
  }
  async load() {
    return (await this.pick()).load()
  }
  async save(data: AppData) {
    return (await this.pick()).save(data)
  }
  async clear() {
    return (await this.pick()).clear()
  }
}

export const storage: StorageAdapter = new AutoAdapter()
