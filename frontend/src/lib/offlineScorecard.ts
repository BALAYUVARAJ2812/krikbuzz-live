import type { MatchDetail } from '../types/cricket';

const DB_NAME = 'krikbuzz-offline-db';
const STORE_NAME = 'scorecards';
const DB_VERSION = 1;

export interface CachedScorecardRecord {
  slug: string;
  match: MatchDetail;
  savedAt: string;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'slug' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

/**
 * Stores ONLY safe, public match scorecard information in IndexedDB.
 * Never stores auth tokens, emails, or private user records.
 */
export async function savePublicScorecardOffline(slug: string, match: MatchDetail): Promise<string | null> {
  try {
    const db = await openDb();
    const savedAt = new Date().toISOString();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put({ slug, match, savedAt } satisfies CachedScorecardRecord);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
    return savedAt;
  } catch {
    return null;
  }
}

export async function loadPublicScorecardOffline(
  slug: string,
): Promise<CachedScorecardRecord | null> {
  try {
    const db = await openDb();
    const record = await new Promise<CachedScorecardRecord | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(slug);
      req.onsuccess = () => resolve((req.result as CachedScorecardRecord | undefined) ?? null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return record;
  } catch {
    return null;
  }
}
