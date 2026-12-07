import { IDBPDatabase, openDB } from 'idb';
import {
  AppSettings,
  AuthSession,
  SkiSchoolDatabaseState,
  SyncQueueItem,
} from '../types/skiSchool';
import { createDemoSeedData, DEFAULT_APP_SETTINGS } from '../data/demoSeed';

const DB_NAME = 'ski-with-skis-pwa-v1';
const DB_VERSION = 1;
const LS_FALLBACK_KEY = 'ski_with_skis_fallback_store_v1';

interface StoredBundle {
  state: SkiSchoolDatabaseState;
  queue: SyncQueueItem[];
  settings: AppSettings;
  session?: AuthSession | null;
}

let dbPromise: Promise<IDBPDatabase> | null = null;

async function getDB(): Promise<IDBPDatabase | null> {
  if (typeof indexedDB === 'undefined') return null;
  try {
    if (!dbPromise) {
      dbPromise = openDB(DB_NAME, DB_VERSION, {
        upgrade(db) {
          if (!db.objectStoreNames.contains('kv')) {
            db.createObjectStore('kv');
          }
        },
      });
    }
    return await dbPromise;
  } catch {
    return null;
  }
}

function readLocalStorageFallback(): StoredBundle | null {
  try {
    const raw = localStorage.getItem(LS_FALLBACK_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as StoredBundle;
  } catch {
    return null;
  }
}

function writeLocalStorageFallback(bundle: StoredBundle): void {
  try {
    localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(bundle));
  } catch {
    // Ignore storage quota errors in restricted frames
  }
}

export async function loadPersistedBundle(): Promise<StoredBundle> {
  const db = await getDB();
  if (db) {
    try {
      const saved = (await db.get('kv', 'bundle')) as StoredBundle | undefined;
      if (saved && saved.state && saved.settings) {
        return saved;
      }
    } catch {
      // Fallback below
    }
  }

  const lsBundle = readLocalStorageFallback();
  if (lsBundle && lsBundle.state && lsBundle.settings) {
    return lsBundle;
  }

  const initial: StoredBundle = {
    state: createDemoSeedData(),
    queue: [],
    settings: { ...DEFAULT_APP_SETTINGS },
  };
  await savePersistedBundle(initial);
  return initial;
}

export async function savePersistedBundle(bundle: StoredBundle): Promise<void> {
  writeLocalStorageFallback(bundle);
  const db = await getDB();
  if (db) {
    try {
      await db.put('kv', bundle, 'bundle');
    } catch {
      // LocalStorage fallback already written
    }
  }
}

export async function resetToDemoSeed(currentSettings?: Partial<AppSettings>): Promise<StoredBundle> {
  const fresh: StoredBundle = {
    state: createDemoSeedData(),
    queue: [],
    settings: {
      ...DEFAULT_APP_SETTINGS,
      ...currentSettings,
      mode: 'demo',
      lastSyncedAt: new Date().toISOString(),
    },
  };
  await savePersistedBundle(fresh);
  return fresh;
}
