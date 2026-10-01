import AsyncStorage from "@react-native-async-storage/async-storage";

// v2 stores canonical Realtime Database record keys for appointments. Keeping
// v1 would allow an old Firestore document ID to be used in a booking mutation.
const CACHE_PREFIX = "alphastar-mobile:v2:";

type CacheEnvelope<T> = {
  savedAt: string;
  value: T;
};

type StorageLike = {
  getItem(key: string): string | null;
  removeItem(key: string): void;
  setItem(key: string, value: string): void;
};

const memoryStorage = new Map<string, string>();
const storageOperations = new Map<string, Promise<unknown>>();
let nativeStorageUnavailable = false;

function inStorageOrder<T>(key: string, action: () => Promise<T>): Promise<T> {
  const previous = storageOperations.get(key) || Promise.resolve();
  const operation = previous.catch(() => undefined).then(action);
  storageOperations.set(key, operation);
  void operation.finally(() => {
    if (storageOperations.get(key) === operation) storageOperations.delete(key);
  }).catch(() => undefined);
  return operation;
}

function cacheDebugEnabled() {
  return process.env.EXPO_PUBLIC_DEBUG_CACHE === "true";
}

function getBrowserStorage(): StorageLike | null {
  let storage: StorageLike | undefined;
  try {
    storage = (globalThis as typeof globalThis & { localStorage?: StorageLike }).localStorage;
  } catch { return null; }
  if (
    !storage ||
    typeof storage.getItem !== "function" ||
    typeof storage.setItem !== "function" ||
    typeof storage.removeItem !== "function"
  ) {
    return null;
  }
  return storage;
}

function markNativeStorageUnavailable(error: unknown) {
  nativeStorageUnavailable = true;
  if (cacheDebugEnabled()) {
    console.debug("Alphastar mobile cache is using fallback storage.", error);
  }
}

async function readRawCache(key: string): Promise<string | null> {
  if (!nativeStorageUnavailable) {
    try {
      return await AsyncStorage.getItem(key);
    } catch (error) {
      markNativeStorageUnavailable(error);
    }
  }

  const browserStorage = getBrowserStorage();
  if (browserStorage) {
    try {
      return browserStorage.getItem(key);
    } catch {
      return memoryStorage.get(key) ?? null;
    }
  }

  return memoryStorage.get(key) ?? null;
}

async function writeRawCache(key: string, value: string): Promise<void> {
  memoryStorage.set(key, value);

  const browserStorage = getBrowserStorage();
  if (browserStorage) {
    try {
      browserStorage.setItem(key, value);
    } catch {
      // Memory storage above keeps the value available for this app session.
    }
  }

  if (nativeStorageUnavailable) return;

  try {
    await AsyncStorage.setItem(key, value);
  } catch (error) {
    markNativeStorageUnavailable(error);
  }
}

async function removeRawCache(key: string): Promise<void> {
  memoryStorage.delete(key);

  const browserStorage = getBrowserStorage();
  if (browserStorage) {
    try {
      browserStorage.removeItem(key);
    } catch {
      // Nothing else to clean up for the browser fallback.
    }
  }

  if (nativeStorageUnavailable) return;

  try {
    await AsyncStorage.removeItem(key);
  } catch (error) {
    markNativeStorageUnavailable(error);
  }
}

function isCacheEnvelope<T>(value: unknown): value is CacheEnvelope<T> {
  return (
    value !== null &&
    typeof value === "object" &&
    "value" in value &&
    "savedAt" in value
  );
}

export function patientDataCacheKey(uid: string) {
  return `${CACHE_PREFIX}patient-data:${uid}`;
}

async function readCacheEntry<T>(key: string): Promise<T | null> {
  try {
    const raw = await readRawCache(key);
    if (!raw) return null;

    const parsed = JSON.parse(raw) as CacheEnvelope<T> | T;
    if (isCacheEnvelope<T>(parsed)) {
      return parsed.value;
    }

    return parsed as T;
  } catch (error) {
    await removeRawCache(key).catch(() => undefined);
    if (cacheDebugEnabled()) {
      console.debug("Alphastar mobile cache entry was reset.", error);
    }
    return null;
  }
}

export function readCache<T>(key: string): Promise<T | null> {
  return inStorageOrder(key, () => readCacheEntry<T>(key));
}

export async function writeCache<T>(key: string, value: T): Promise<void> {
  try {
    const envelope: CacheEnvelope<T> = {
      savedAt: new Date().toISOString(),
      value,
    };
    const encoded = JSON.stringify(envelope);
    await inStorageOrder(key, () => writeRawCache(key, encoded));
  } catch (error) {
    if (cacheDebugEnabled()) {
      console.debug("Unable to save Alphastar mobile cache.", error);
    }
  }
}

export async function removeCache(key: string): Promise<void> {
  await inStorageOrder(key, () => removeRawCache(key));
}
