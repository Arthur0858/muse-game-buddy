// 小步陪玩 v1.4.0：角色卡圖片的本機儲存層。
//
// 本機上傳的頭像與表情圖（data URL）改存 IndexedDB，角色卡中繼資料只留 "idb:<key>" 參照，
// 避免多張角色卡的圖片撞到 localStorage 約 5 MB 的上限。
// 沒有 IndexedDB、開啟失敗或寫入失敗時，安全降級：
// 1. 先試 localStorage 的獨立鍵（每張圖一個鍵，仍受配額限制）；
// 2. 再不行就只存在記憶體，這次開啟期間仍可顯示，並回報 persisted=false 讓畫面提示。
// 不碰 DOM 以外的東西；indexedDB 由呼叫端傳入，方便單元測試。

import { idbKeyOf, idbRef, isIdbRef } from "./cards";

export const IMAGE_DB_NAME = "xiaobu-buddy-images";
export const IMAGE_STORE = "images";
export const FALLBACK_PREFIX = "xiaobu-buddy-card-img:";

export type ImageBackend = "indexeddb" | "localstorage" | "memory";

export type ImageStore = {
  backend: ImageBackend;
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<boolean>;
  delete(key: string): Promise<void>;
  keys(): Promise<string[]>;
};

type KV = Pick<Storage, "getItem" | "setItem" | "removeItem"> & Partial<Pick<Storage, "key" | "length">>;

export function memoryImageStore(): ImageStore {
  const m = new Map<string, string>();
  return {
    backend: "memory",
    async get(key) {
      return m.get(key) ?? null;
    },
    async set(key, value) {
      m.set(key, value);
      return true;
    },
    async delete(key) {
      m.delete(key);
    },
    async keys() {
      return [...m.keys()];
    },
  };
}

export function localStorageImageStore(storage: KV): ImageStore {
  const mem = memoryImageStore();
  return {
    backend: "localstorage",
    async get(key) {
      try {
        const v = storage.getItem(FALLBACK_PREFIX + key);
        if (v !== null) return v;
      } catch {}
      return mem.get(key);
    },
    async set(key, value) {
      try {
        storage.setItem(FALLBACK_PREFIX + key, value);
        return true;
      } catch {
        // 配額不足：留在記憶體
        await mem.set(key, value);
        return false;
      }
    },
    async delete(key) {
      try {
        storage.removeItem(FALLBACK_PREFIX + key);
      } catch {}
      await mem.delete(key);
    },
    async keys() {
      const out = new Set<string>(await mem.keys());
      try {
        const len = storage.length ?? 0;
        for (let i = 0; i < len; i++) {
          const k = storage.key?.(i);
          if (k && k.startsWith(FALLBACK_PREFIX)) out.add(k.slice(FALLBACK_PREFIX.length));
        }
      } catch {}
      return [...out];
    },
  };
}

function req<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error ?? new Error("IndexedDB 請求失敗"));
  });
}

export function openIndexedDb(factory: IDBFactory, timeoutMs = 4000): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    let done = false;
    const timer = setTimeout(() => {
      if (!done) {
        done = true;
        reject(new Error("IndexedDB 開啟逾時"));
      }
    }, timeoutMs);
    let r: IDBOpenDBRequest;
    try {
      r = factory.open(IMAGE_DB_NAME, 1);
    } catch (e) {
      clearTimeout(timer);
      reject(e);
      return;
    }
    r.onupgradeneeded = () => {
      const db = r.result;
      if (!db.objectStoreNames.contains(IMAGE_STORE)) db.createObjectStore(IMAGE_STORE);
    };
    r.onsuccess = () => {
      if (done) {
        try {
          r.result.close();
        } catch {}
        return;
      }
      done = true;
      clearTimeout(timer);
      resolve(r.result);
    };
    r.onerror = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      reject(r.error ?? new Error("IndexedDB 開啟失敗"));
    };
    r.onblocked = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      reject(new Error("IndexedDB 被封鎖"));
    };
  });
}

export function indexedDbImageStore(db: IDBDatabase): ImageStore {
  const tx = <T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>) => {
    const t = db.transaction(IMAGE_STORE, mode);
    return req(fn(t.objectStore(IMAGE_STORE)));
  };
  return {
    backend: "indexeddb",
    async get(key) {
      const v = await tx("readonly", (s) => s.get(key) as IDBRequest<unknown>);
      return typeof v === "string" ? v : null;
    },
    async set(key, value) {
      await tx("readwrite", (s) => s.put(value, key));
      return true;
    },
    async delete(key) {
      await tx("readwrite", (s) => s.delete(key));
    },
    async keys() {
      const ks = await tx("readonly", (s) => s.getAllKeys());
      return ks.map((k) => String(k));
    },
  };
}

/** 依序嘗試 IndexedDB → localStorage → 記憶體。永遠會回傳可用的儲存層。 */
export async function openImageStore(factory: IDBFactory | null | undefined, storage: KV | null | undefined): Promise<ImageStore> {
  if (factory && typeof factory.open === "function") {
    try {
      const db = await openIndexedDb(factory);
      const store = indexedDbImageStore(db);
      // 實際寫讀一次，確認可用（部分 WebView 開得起來但寫入失敗）
      await store.set("__probe__", "1");
      const got = await store.get("__probe__");
      await store.delete("__probe__");
      if (got === "1") return store;
    } catch {}
  }
  if (storage) return localStorageImageStore(storage);
  return memoryImageStore();
}

export function imageKey(cardId: string, slot: string): string {
  return cardId + ":" + slot;
}

/**
 * 把角色卡裡的 data URL 圖片寫進儲存層，換成 "idb:<key>" 參照。
 * 寫入失敗時保留原本的 data URL（呼叫端之後仍可顯示）。
 */
export async function stashCardImages<T extends { id: string; avatar: { main: string | null; expressions: Record<string, string | undefined> } }>(
  cards: readonly T[],
  store: ImageStore,
): Promise<{ cards: T[]; allPersisted: boolean }> {
  let allPersisted = true;
  const out: T[] = [];
  for (const c of cards) {
    const put = async (slot: string, v: string | null | undefined): Promise<string | null> => {
      if (!v) return null;
      if (!v.startsWith("data:image/")) return v;
      const key = imageKey(c.id, slot);
      try {
        const ok = await store.set(key, v);
        if (!ok) allPersisted = false;
        // 記憶體或 localStorage 降級也用同樣的參照，讀取時由 resolveImages 還原
        return idbRef(key);
      } catch {
        allPersisted = false;
        return v;
      }
    };
    const main = await put("main", c.avatar.main);
    const expressions: Record<string, string | undefined> = {};
    for (const [k, v] of Object.entries(c.avatar.expressions)) {
      const r = await put("expr-" + k, v);
      if (r) expressions[k] = r;
    }
    out.push({ ...c, avatar: { main, expressions } });
  }
  return { cards: out, allPersisted };
}

/** 讀出所有 idb 參照對應的 data URL。找不到的參照不會出現在結果裡。 */
export async function loadImageRefs(refs: readonly string[], store: ImageStore): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const ref of new Set(refs)) {
    if (!isIdbRef(ref)) continue;
    try {
      const v = await store.get(idbKeyOf(ref));
      if (v) out[ref] = v;
    } catch {}
  }
  return out;
}

/** 刪掉不屬於任何現存角色卡的圖片（例如刪卡或換圖後留下的）。失敗時忽略。 */
export async function pruneImages(cards: readonly { id: string; avatar: { main: string | null; expressions: Record<string, string | undefined> } }[], store: ImageStore): Promise<number> {
  const keep = new Set<string>();
  for (const c of cards) {
    if (c.avatar.main && isIdbRef(c.avatar.main)) keep.add(idbKeyOf(c.avatar.main));
    for (const v of Object.values(c.avatar.expressions)) if (v && isIdbRef(v)) keep.add(idbKeyOf(v));
  }
  let removed = 0;
  try {
    for (const k of await store.keys()) {
      if (!keep.has(k)) {
        await store.delete(k);
        removed++;
      }
    }
  } catch {}
  return removed;
}
