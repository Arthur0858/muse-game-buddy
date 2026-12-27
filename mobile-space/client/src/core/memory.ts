// 小步陪玩 v2.1.0：輕量本機對話記憶（目前遊戲名稱＋近期關鍵事件摘要，防爆 Context）。

export const MEMORY_KEY = "xiaobu-buddy-memory-v1";
export const MAX_GAME_TITLE = 48;
export const MAX_MEMORY_NOTES = 6;
export const MAX_NOTE_LEN = 80;

export type CompanionMemory = {
  enabled: boolean;
  gameTitle: string;
  notes: string[];
  updatedAt: string;
};

export function defaultMemory(): CompanionMemory {
  return {
    enabled: true,
    gameTitle: "",
    notes: [],
    updatedAt: "",
  };
}

export function normalizeMemory(input: unknown): CompanionMemory {
  const o = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const rawNotes = Array.isArray(o.notes) ? o.notes : [];
  const notes = rawNotes
    .filter((n): n is string => typeof n === "string")
    .map((n) => n.replace(/s+/g, " ").trim().slice(0, MAX_NOTE_LEN))
    .filter(Boolean)
    .slice(-MAX_MEMORY_NOTES);
  return {
    enabled: typeof o.enabled === "boolean" ? o.enabled : true,
    gameTitle: typeof o.gameTitle === "string" ? o.gameTitle.replace(/s+/g, " ").trim().slice(0, MAX_GAME_TITLE) : "",
    notes,
    updatedAt: typeof o.updatedAt === "string" ? o.updatedAt : "",
  };
}

export function loadCompanionMemory(storage: Pick<Storage, "getItem"> | null | undefined): CompanionMemory {
  try {
    const raw = storage?.getItem(MEMORY_KEY);
    if (!raw) return defaultMemory();
    return normalizeMemory(JSON.parse(raw));
  } catch {
    return defaultMemory();
  }
}

export function saveCompanionMemory(storage: Pick<Storage, "setItem"> | null | undefined, mem: CompanionMemory): boolean {
  try {
    storage?.setItem(MEMORY_KEY, JSON.stringify(normalizeMemory(mem)));
    return !!storage;
  } catch {
    return false;
  }
}

export function clearCompanionMemory(storage: Pick<Storage, "removeItem"> | null | undefined): CompanionMemory {
  try {
    storage?.removeItem(MEMORY_KEY);
  } catch {
    // ignore
  }
  return defaultMemory();
}

export function addMemoryNote(mem: CompanionMemory, note: string, nowIso: string = new Date().toISOString()): CompanionMemory {
  const clean = String(note || "").replace(/s+/g, " ").trim().slice(0, MAX_NOTE_LEN);
  if (!clean) return mem;
  const next = [...mem.notes.filter((n) => n !== clean), clean].slice(-MAX_MEMORY_NOTES);
  return { ...mem, notes: next, updatedAt: nowIso };
}

/** 串成精簡短脈絡（上限 ~320 字元）附帶給 AI，絕不撐爆 Context。 */
export function formatMemoryContext(mem: CompanionMemory): string {
  if (!mem.enabled) return "";
  const parts: string[] = [];
  if (mem.gameTitle) parts.push(`Game: ${mem.gameTitle}`);
  if (mem.notes.length > 0) parts.push(`Recent: ${mem.notes.slice(-4).join(" / ")}`);
  return parts.join(" | ").slice(0, 320);
}
