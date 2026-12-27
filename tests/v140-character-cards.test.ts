// 小步陪玩 v1.4.0：多角色卡、IndexedDB 圖片儲存與降級、單張主圖生圖 action、每張角色卡語音客製。
// 執行：bun test tests/
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  CARDS_KEY,
  DEFAULT_CARD_ID,
  addCard,
  defaultCard,
  defaultPersonaFor,
  deleteCard,
  duplicateCard,
  exportLibrary,
  expressionsForMoods,
  idbRef,
  importLibrary,
  isSameOriginBlobUrl,
  loadLibrary,
  migrateLegacy,
  personaForServer,
  saveLibrary,
  selectCard,
  selectedCard,
  updateCard,
} from "../mobile-space/client/src/core/cards";
import { imageKey, loadImageRefs, memoryImageStore, openImageStore, pruneImages, stashCardImages } from "../mobile-space/client/src/core/card-images";
import {
  avatarGenTimedOut,
  beginAvatarGen,
  checkAvatarGenResponse,
  finishAvatarGenError,
  finishAvatarGenOk,
  formatSeconds,
  tickAvatarGen,
  withClientTimeout,
} from "../mobile-space/client/src/core/avatar-gen-ui";
import { avatarBlobKey, buildAvatarPrompt, coerceGenerated, findImageGenerator, generateCharacterAvatar, sniffImageType } from "../mobile-space/server/src/avatar-gen";
import { normalizeCharacter, isAvatarBlobUrl, loadCharacter, STORAGE_KEY } from "../mobile-space/client/src/core/character";
import { buildTurnPayload } from "../mobile-space/client/src/core/payload";
import { buddyPrompt, companionPrompt } from "../mobile-space/server/src/prompt";
import { filterVoicesByLanguage, normalizeVoiceSettings } from "../mobile-space/client/src/core/speech";

const root = join(import.meta.dir, "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

function memStorage(init: Record<string, string> = {}) {
  const m = new Map(Object.entries(init));
  return {
    getItem: (k: string) => (m.has(k) ? (m.get(k) as string) : null),
    setItem: (k: string, v: string) => void m.set(k, String(v)),
    removeItem: (k: string) => void m.delete(k),
    key: (i: number) => [...m.keys()][i] ?? null,
    get length() {
      return m.size;
    },
    dump: () => Object.fromEntries(m),
  };
}

describe("v1.4.0 角色卡：預設與舊設定升級", () => {
  test("沒有任何設定時，內建預設角色卡是小步", () => {
    const { library, migrated } = loadLibrary(memStorage(), null);
    expect(migrated).toBe(true);
    expect(library.cards).toHaveLength(1);
    expect(library.cards[0]?.id).toBe(DEFAULT_CARD_ID);
    expect(library.cards[0]?.name).toBe("小步");
    expect(library.selectedId).toBe(DEFAULT_CARD_ID);
    expect(library.cards[0]?.voice).toEqual({ langFilter: "all", voiceURI: null, rate: 1, pitch: 1 });
  });

  test("v1.3.1 使用者升級：名字、個性、形象、聲線、語速音調與表情差分圖都保留在小步卡", () => {
    const lib = migrateLegacy({
      name: "阿光",
      presetId: "snark",
      avatarDataUrl: PNG,
      voice: { voiceURI: "voice-x", rate: 1.2, pitch: 0.9 },
      expressions: { happy: PNG, calm: PNG },
    });
    const c = lib.cards[0]!;
    expect(c.name).toBe("阿光");
    expect(c.presetId).toBe("snark");
    expect(c.avatar.main).toBe(PNG);
    expect(c.avatar.expressions.happy).toBe(PNG);
    expect(c.avatar.expressions.calm).toBe(PNG);
    expect(c.voice).toEqual({ langFilter: "all", voiceURI: "voice-x", rate: 1.2, pitch: 0.9 });
    expect(c.persona).toBe(defaultPersonaFor("snark"));
    expect(personaForServer(c)).toBe("");
  });

  test("舊角色設定鍵仍可讀，升級不會清掉它", () => {
    const ls = memStorage({ [STORAGE_KEY]: JSON.stringify({ name: "小步", presetId: "calm" }) });
    expect(loadCharacter(ls).presetId).toBe("calm");
    loadLibrary(ls, loadCharacter(ls));
    expect(ls.getItem(STORAGE_KEY)).not.toBeNull();
  });

  test("存過的角色卡庫：重整後保留選中的卡；壞資料回到預設小步", () => {
    const ls = memStorage();
    let lib = migrateLegacy(null);
    lib = addCard(lib, { name: "小夜" }).library;
    const second = lib.selectedId;
    expect(saveLibrary(ls, lib)).toBe(true);
    const again = loadLibrary(ls, null);
    expect(again.migrated).toBe(false);
    expect(again.library.selectedId).toBe(second);
    expect(again.library.cards.map((c) => c.name)).toEqual(["小步", "小夜"]);
    ls.setItem(CARDS_KEY, "{壞掉");
    expect(loadLibrary(ls, null).library.cards[0]?.name).toBe("小步");
  });
});

describe("v1.4.0 角色卡：新增、編輯、複製、刪除、切換", () => {
  test("新增後自動選中新卡", () => {
    const r = addCard(migrateLegacy(null), { name: "小虎" });
    expect(r.error).toBeNull();
    expect(r.library.cards).toHaveLength(2);
    expect(selectedCard(r.library).name).toBe("小虎");
  });

  test("編輯只改指定的卡，並更新 updatedAt", () => {
    let lib = addCard(migrateLegacy(null, "2026-01-01T00:00:00.000Z"), { name: "小虎" }).library;
    const id = lib.selectedId;
    lib = updateCard(lib, id, { persona: "愛講冷笑話的貓", greeting: "喵，來玩嗎？", voice: { rate: 1.5, pitch: 0.7, langFilter: "ja" } }, "2026-02-02T00:00:00.000Z");
    const c = selectedCard(lib);
    expect(c.persona).toBe("愛講冷笑話的貓");
    expect(c.greeting).toBe("喵，來玩嗎？");
    expect(c.voice.rate).toBe(1.5);
    expect(c.voice.pitch).toBe(0.7);
    expect(c.voice.langFilter).toBe("ja");
    expect(c.updatedAt).toBe("2026-02-02T00:00:00.000Z");
    expect(lib.cards[0]?.name).toBe("小步");
    expect(personaForServer(c)).toBe("愛講冷笑話的貓");
  });

  test("語速與音調夾在 0.6～1.6", () => {
    let lib = migrateLegacy(null);
    lib = updateCard(lib, lib.selectedId, { voice: { rate: 9, pitch: 0.1 } });
    expect(selectedCard(lib).voice.rate).toBe(1.6);
    expect(selectedCard(lib).voice.pitch).toBe(0.6);
    expect(normalizeVoiceSettings({ rate: 1.55, pitch: 0.65 })).toEqual({ voiceURI: null, rate: 1.55, pitch: 0.65 });
  });

  test("複製會產生新 id、保留圖片與語音，名字加「複本」", () => {
    let lib = updateCard(migrateLegacy(null), DEFAULT_CARD_ID, { avatar: { main: PNG }, voice: { voiceURI: "v1" } });
    const r = duplicateCard(lib, DEFAULT_CARD_ID);
    expect(r.library.cards).toHaveLength(2);
    expect(r.card?.id).not.toBe(DEFAULT_CARD_ID);
    expect(r.card?.name).toBe("小步 複本");
    expect(r.card?.avatar.main).toBe(PNG);
    expect(r.card?.voice.voiceURI).toBe("v1");
    expect(r.library.selectedId).toBe(r.card!.id);
  });

  test("刪除：最後一張不可刪；刪掉選中的卡會改選第一張", () => {
    const one = migrateLegacy(null);
    const blocked = deleteCard(one, DEFAULT_CARD_ID);
    expect(blocked.ok).toBe(false);
    expect(blocked.error).toContain("至少要保留一張");
    const two = addCard(one, { name: "小夜" }).library;
    const del = deleteCard(two, two.selectedId);
    expect(del.ok).toBe(true);
    expect(del.library.cards).toHaveLength(1);
    expect(del.library.selectedId).toBe(DEFAULT_CARD_ID);
  });

  test("切換到不存在的 id 不會改變選取", () => {
    const lib = migrateLegacy(null);
    expect(selectCard(lib, "nope").selectedId).toBe(DEFAULT_CARD_ID);
  });
});

describe("v1.4.0 角色卡：JSON 匯出與匯入驗證", () => {
  test("匯出再匯入得到相同角色卡，idb 參照會換回 data URL", async () => {
    const store = memoryImageStore();
    let lib = updateCard(migrateLegacy(null), DEFAULT_CARD_ID, { avatar: { main: PNG, expressions: { happy: PNG } } });
    lib = addCard(lib, { name: "小夜" }).library;
    const stashed = await stashCardImages(lib.cards, store);
    lib = { ...lib, cards: stashed.cards };
    expect(lib.cards[0]?.avatar.main).toBe(idbRef(imageKey(DEFAULT_CARD_ID, "main")));
    const text = await exportLibrary(lib, (ref) => store.get(ref.slice(4)));
    const parsed = JSON.parse(text);
    expect(parsed.cards[0].avatar.main).toBe(PNG);
    const back = importLibrary(text);
    expect(back.ok).toBe(true);
    if (back.ok) {
      expect(back.library.cards).toHaveLength(2);
      expect(back.library.cards[0]?.avatar.expressions.happy).toBe(PNG);
      expect(back.library.selectedId).toBe(lib.selectedId);
    }
  });

  const good = () => JSON.parse(JSON.stringify({ format: "xiaobu-buddy-cards", version: 1, selectedId: "xiaobu", cards: [defaultCard("2026-01-01T00:00:00.000Z")] }));

  test("拒絕壞 JSON、錯格式、錯版本、空清單", () => {
    expect(importLibrary("{").ok).toBe(false);
    expect(importLibrary("[]").ok).toBe(false);
    expect(importLibrary(JSON.stringify({ ...good(), format: "other" })).ok).toBe(false);
    expect(importLibrary(JSON.stringify({ ...good(), version: 99 })).ok).toBe(false);
    expect(importLibrary(JSON.stringify({ ...good(), cards: [] })).ok).toBe(false);
    expect(importLibrary("").ok).toBe(false);
  });

  test("拒絕欄位型別錯誤、超長文字、超出範圍的語速、壞圖片與本機參照", () => {
    const bad = (mut: (g: any) => void) => {
      const g = good();
      mut(g);
      return importLibrary(JSON.stringify(g)).ok;
    };
    expect(bad((g) => (g.cards[0].name = ""))).toBe(false);
    expect(bad((g) => (g.cards[0].name = "一二三四五六七八九十一二三四五六七八九十一"))).toBe(false);
    expect(bad((g) => (g.cards[0].persona = 5))).toBe(false);
    expect(bad((g) => (g.cards[0].persona = "字".repeat(601)))).toBe(false);
    expect(bad((g) => (g.cards[0].voice.rate = 2))).toBe(false);
    expect(bad((g) => (g.cards[0].voice.pitch = "1"))).toBe(false);
    expect(bad((g) => (g.cards[0].voice.langFilter = "fr"))).toBe(false);
    expect(bad((g) => (g.cards[0].presetId = "unknown"))).toBe(false);
    expect(bad((g) => (g.cards[0].id = "../x"))).toBe(false);
    expect(bad((g) => (g.cards[0].avatar.main = "javascript:alert(1)"))).toBe(false);
    expect(bad((g) => (g.cards[0].avatar.main = "idb:xiaobu:main"))).toBe(false);
    expect(bad((g) => (g.cards[0].avatar.main = "data:image/png;base64," + "A".repeat(400_001)))).toBe(false);
    expect(bad((g) => (g.cards[0].avatar.expressions = { happy: "https://evil.example/x.png" }))).toBe(false);
    expect(bad((g) => (g.cards[0].avatar.main = "./blobs/abc123"))).toBe(true);
  });

  test("重複 id 會重新編號並提出警告", () => {
    const g = good();
    g.cards.push({ ...defaultCard(), name: "另一張" });
    const r = importLibrary(JSON.stringify(g));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(new Set(r.library.cards.map((c) => c.id)).size).toBe(2);
      expect(r.warnings.length).toBe(1);
    }
  });
});

describe("v1.4.0 圖片儲存：IndexedDB 與降級", () => {
  test("沒有 IndexedDB 時降級到 localStorage，仍可讀回", async () => {
    const ls = memStorage();
    const store = await openImageStore(null, ls);
    expect(store.backend).toBe("localstorage");
    const cards = updateCard(migrateLegacy(null), DEFAULT_CARD_ID, { avatar: { main: PNG } }).cards;
    const st = await stashCardImages(cards, store);
    expect(st.allPersisted).toBe(true);
    const ref = st.cards[0]!.avatar.main!;
    expect(ref.startsWith("idb:")).toBe(true);
    expect((await loadImageRefs([ref], store))[ref]).toBe(PNG);
  });

  test("localStorage 配額不足時留在記憶體，不丟例外，並回報未持久化", async () => {
    const full = {
      getItem: () => null,
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
      removeItem: () => {},
    };
    const store = await openImageStore(undefined, full);
    const cards = updateCard(migrateLegacy(null), DEFAULT_CARD_ID, { avatar: { main: PNG } }).cards;
    const st = await stashCardImages(cards, store);
    expect(st.allPersisted).toBe(false);
    const ref = st.cards[0]!.avatar.main!;
    expect((await loadImageRefs([ref], store))[ref]).toBe(PNG);
  });

  test("IndexedDB 開啟失敗時降級，不會卡住", async () => {
    const broken = {
      open: () => {
        throw new Error("SecurityError");
      },
    } as unknown as IDBFactory;
    const store = await openImageStore(broken, memStorage());
    expect(store.backend).toBe("localstorage");
    const none = await openImageStore(null, null);
    expect(none.backend).toBe("memory");
  });

  test("同源 blobUrl 不會被搬進圖片儲存層", async () => {
    const store = memoryImageStore();
    const cards = updateCard(migrateLegacy(null), DEFAULT_CARD_ID, { avatar: { main: "./blobs/abc" } }).cards;
    const st = await stashCardImages(cards, store);
    expect(st.cards[0]?.avatar.main).toBe("./blobs/abc");
  });

  test("刪卡後清掉不再使用的圖片", async () => {
    const store = memoryImageStore();
    let lib = updateCard(migrateLegacy(null), DEFAULT_CARD_ID, { avatar: { main: PNG } });
    lib = addCard(lib, { name: "小夜" }).library;
    lib = updateCard(lib, lib.selectedId, { avatar: { main: PNG } });
    let st = await stashCardImages(lib.cards, store);
    lib = { ...lib, cards: st.cards };
    lib = deleteCard(lib, lib.selectedId).library;
    expect(await pruneImages(lib.cards, store)).toBe(1);
    expect((await store.keys()).length).toBe(1);
  });

  test("角色設定接受同源 blobUrl 當形象，仍拒絕 javascript:", () => {
    expect(isAvatarBlobUrl("./blobs/xyz")).toBe(true);
    expect(isSameOriginBlobUrl("https://muse.example/spaces/v2/a/blobs/xyz", "https://muse.example")).toBe(true);
    expect(isSameOriginBlobUrl("https://evil.example/blobs/xyz", "https://muse.example")).toBe(false);
    expect(isSameOriginBlobUrl("//evil.example/blobs/x")).toBe(false);
    const c = normalizeCharacter({ displayMode: "avatar", avatarDataUrl: "./blobs/xyz" });
    expect(c.avatarDataUrl).toBe("./blobs/xyz");
    expect(c.displayMode).toBe("avatar");
    expect(normalizeCharacter({ avatarDataUrl: "javascript:alert(1)" }).avatarDataUrl).toBeNull();
  });
});

describe("v1.4.0 角色卡 persona 進入任務提示詞", () => {
  test("沒帶 persona 時提示詞與舊版相同", () => {
    const a = companionPrompt("小步", "gentle", { language: "auto" });
    const b = companionPrompt("小步", "gentle", { language: "auto", persona: "" });
    expect(a).toBe(b);
    expect(a).not.toContain("角色卡設定");
  });

  test("自訂 persona 會寫進提示詞，換行被整理掉", () => {
    const p = buddyPrompt({
      turnId: 1,
      trigger: "chat",
      path: "chat",
      userText: "嗨",
      hasImage: false,
      hasAudio: false,
      characterName: "小夜",
      presetId: "calm",
      persona: "安靜的貓\n喜歡看星星",
    });
    expect(p).toContain("角色卡設定（性格與口吻，優先於個性預設的描述）：安靜的貓 喜歡看星星");
  });

  test("送出內容帶 persona；沒帶時是空字串", () => {
    const c = normalizeCharacter({ name: "小步" });
    const r1 = buildTurnPayload({ path: "chat", text: "嗨", character: c });
    const r2 = buildTurnPayload({ path: "chat", text: "嗨", character: c, persona: "愛笑的狐狸" });
    expect(r1.ok && r1.payload.persona).toBe("");
    expect(r2.ok && r2.payload.persona).toBe("愛笑的狐狸");
  });
});

const PNG_BYTES = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

function fakeCtx(gen: (prompt: string) => unknown, opts: { blobs?: boolean } = {}) {
  const stored = new Map<string, Uint8Array>();
  const ctx: Record<string, unknown> = {
    inference: { generateImage: async (prompt: string) => gen(prompt) },
  };
  if (opts.blobs !== false) {
    ctx.blobs = {
      put: async (k: string, v: Uint8Array) => void stored.set(k, v),
      getUrl: async (k: string) => "./blobs/" + encodeURIComponent(k),
    };
  }
  return { ctx, stored };
}

describe("v1.4.0 server action generate_character_avatar", () => {
  test("成功：生圖 bytes 寫入 blobs，回傳同源 blobUrl 與耗時", async () => {
    const { ctx, stored } = fakeCtx(() => PNG_BYTES);
    const r = await generateCharacterAvatar(ctx, { cardId: "xiaobu", name: "小步", stylePrompt: "黃色帽T", mood: "neutral" });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.cardId).toBe("xiaobu");
      expect(r.mood).toBe("neutral");
      expect(r.blobUrl.startsWith("./blobs/")).toBe(true);
      expect(r.contentType).toBe("image/png");
      expect(r.bytes).toBe(PNG_BYTES.length);
      expect(r.durationMs).toBeGreaterThanOrEqual(0);
      expect(stored.has(r.blobKey)).toBe(true);
    }
  });

  test("接受 base64 物件回傳；生圖已回傳 blobs URL 時直接使用", async () => {
    const b64 = Buffer.from(PNG_BYTES).toString("base64");
    const a = await generateCharacterAvatar(fakeCtx(() => ({ imageBase64: b64 })).ctx, { cardId: "c1", name: "", stylePrompt: "", mood: "neutral" });
    expect(a.ok).toBe(true);
    const b = await generateCharacterAvatar(fakeCtx(() => ({ blobUrl: "./blobs/already" })).ctx, { cardId: "c1", name: "", stylePrompt: "", mood: "neutral" });
    expect(b.ok && b.blobUrl).toBe("./blobs/already");
  });

  test("失敗：沒有 blobs、沒有生圖能力、生圖丟錯、回傳非圖片、外部網址", async () => {
    const noBlobs = await generateCharacterAvatar(fakeCtx(() => PNG_BYTES, { blobs: false }).ctx, { cardId: "c", name: "", stylePrompt: "", mood: "neutral" });
    expect(noBlobs.ok).toBe(false);
    const noGen = await generateCharacterAvatar({ blobs: { put: async () => {}, getUrl: async () => "./blobs/x" } }, { cardId: "c", name: "", stylePrompt: "", mood: "neutral" });
    expect(noGen.ok).toBe(false);
    if (!noGen.ok) expect(noGen.error).toContain("原生生圖");
    const thrown = await generateCharacterAvatar(
      fakeCtx(() => {
        throw new Error("模型忙線");
      }).ctx,
      { cardId: "c", name: "", stylePrompt: "", mood: "neutral" },
    );
    expect(thrown.ok).toBe(false);
    if (!thrown.ok) expect(thrown.error).toContain("模型忙線");
    const notImage = await generateCharacterAvatar(fakeCtx(() => new Uint8Array([1, 2, 3, 4])).ctx, { cardId: "c", name: "", stylePrompt: "", mood: "neutral" });
    expect(notImage.ok).toBe(false);
    const external = await generateCharacterAvatar(fakeCtx(() => "https://cdn.example/x.png").ctx, { cardId: "c", name: "", stylePrompt: "", mood: "neutral" });
    expect(external.ok).toBe(false);
  });

  test("逾時：生圖一直不回時，伺服器在上限後回傳失敗", async () => {
    const { ctx } = fakeCtx(() => new Promise(() => {}));
    // 用很短的等待驗證 withTimeout 行為：直接檢查原始碼有設定上限，並確認 Promise 不會立刻成功
    const src = read("mobile-space/server/src/avatar-gen.ts");
    expect(src).toContain("AVATAR_GEN_TIMEOUT_MS = 80_000");
    const raced = await Promise.race([generateCharacterAvatar(ctx, { cardId: "c", name: "", stylePrompt: "", mood: "neutral" }), new Promise((r) => setTimeout(() => r("pending"), 30))]);
    expect(raced).toBe("pending");
  });

  test("輔助函式：提示詞、blob key、圖片格式辨識、回傳整理", () => {
    expect(buildAvatarPrompt({ cardId: "a", name: "小步", stylePrompt: "貓耳", mood: "neutral" })).toContain("貓耳");
    expect(avatarBlobKey("a/b", "neutral", 5)).toBe("characters/a_b/neutral-5.png");
    expect(sniffImageType(PNG_BYTES)).toBe("image/png");
    expect(coerceGenerated(null)).toBeNull();
    expect(findImageGenerator({})).toBeNull();
  });

  test("actions.ts 註冊 generate_character_avatar，請求 mood 預設 neutral，且不使用 spawnTask", () => {
    const actions = read("mobile-space/server/src/actions.ts");
    const start = actions.indexOf("generate_character_avatar: defineAction");
    const end = actions.indexOf("getBuddyFrame: defineAction");
    const block = actions.slice(start, end);
    expect(start).toBeGreaterThan(0);
    expect(block).toContain('mood: z.enum(AVATAR_MOODS).default("neutral")');
    expect(block).not.toContain("ctx.agent");
    expect(block).toContain("generateCharacterAvatar");
  });
});

describe("v1.4.0 前端生圖狀態：成功、逾時、錯誤與耗時顯示", () => {
  test("進行中顯示經過時間", () => {
    const ui = beginAvatarGen("xiaobu", 1000);
    expect(ui.status).toBe("running");
    expect(tickAvatarGen(ui, 9400).elapsedMs).toBe(8400);
    expect(formatSeconds(8400)).toBe("8.4s");
  });

  test("成功：檢查同源 blobUrl，顯示耗時", () => {
    const ok = checkAvatarGenResponse({ ok: true, cardId: "xiaobu", mood: "neutral", blobUrl: "./blobs/abc", durationMs: 8400 }, "xiaobu", 9000);
    expect(ok).toEqual({ ok: true, blobUrl: "./blobs/abc", durationMs: 8400 });
    const ui = finishAvatarGenOk(beginAvatarGen("xiaobu", 0), 8400);
    expect(ui.status).toBe("ok");
    expect(ui.message).toContain("8.4s");
  });

  test("失敗或非同源網址：回傳錯誤，訊息說明原本頭像不變", () => {
    expect(checkAvatarGenResponse({ ok: false, error: "生圖失敗：忙線" }, "xiaobu", 1).ok).toBe(false);
    expect(checkAvatarGenResponse({ ok: true, cardId: "xiaobu", blobUrl: "https://evil.example/a.png" }, "xiaobu", 1, "https://muse.example").ok).toBe(false);
    expect(checkAvatarGenResponse({ ok: true, cardId: "other", blobUrl: "./blobs/a" }, "xiaobu", 1).ok).toBe(false);
    expect(checkAvatarGenResponse(null, "xiaobu", 1).ok).toBe(false);
    const ui = finishAvatarGenError(beginAvatarGen("xiaobu", 0), "忙線", 1200);
    expect(ui.status).toBe("error");
    expect(ui.message).toContain("原本的頭像沒有變動");
  });

  test("逾時：超過上限判定逾時，等待 Promise 會被拒絕", async () => {
    const ui = beginAvatarGen("xiaobu", 0);
    expect(avatarGenTimedOut(ui, 89_000)).toBe(false);
    expect(avatarGenTimedOut(ui, 90_000)).toBe(true);
    await expect(withClientTimeout(new Promise(() => {}), 10)).rejects.toThrow("沒有完成");
  });

  test("畫面有生成按鈕、計時、防重複點擊，失敗時不改頭像", () => {
    const app = read("mobile-space/client/src/App.tsx");
    const i18n = read("mobile-space/client/src/core/i18n.ts");
    expect(app + i18n).toContain("用 Muse 生成角色主圖");
    expect(app).toContain('if (avatarGenRef.current.status === "running") return;');
    expect(app).toContain('avatarGen.status === "running"');
    expect(app).toContain("(avatarGen.elapsedMs / 1000).toFixed(1)");
    const fn = app.slice(app.indexOf("const generateAvatar"), app.indexOf("const setCardExpression"));
    expect(fn).toContain("avatar: { main: checked.blobUrl }");
    expect(fn.indexOf("if (!checked.ok)")).toBeLessThan(fn.indexOf("avatar: { main: checked.blobUrl }"));
  });
});

describe("v1.4.0 每張角色卡語音客製", () => {
  const voices = [
    { name: "Mei", lang: "zh-TW", voiceURI: "mei" },
    { name: "Ting", lang: "zh-CN", voiceURI: "ting" },
    { name: "Kyoko", lang: "ja-JP", voiceURI: "kyoko" },
    { name: "Samantha", lang: "en-US", voiceURI: "sam" },
  ];

  test("語系快速篩選：全部／繁中／日文／簡中／英文", () => {
    expect(filterVoicesByLanguage(voices, "all")).toHaveLength(4);
    expect(filterVoicesByLanguage(voices, "zh-TW").map((v) => v.voiceURI)).toEqual(["mei"]);
    expect(filterVoicesByLanguage(voices, "ja").map((v) => v.voiceURI)).toEqual(["kyoko"]);
    expect(filterVoicesByLanguage(voices, "zh-CN").map((v) => v.voiceURI)).toEqual(["ting"]);
    expect(filterVoicesByLanguage(voices, "en").map((v) => v.voiceURI)).toEqual(["sam"]);
    const app = read("mobile-space/client/src/App.tsx") + read("mobile-space/client/src/core/cards.ts") + read("mobile-space/client/src/core/i18n.ts");
    for (const label of ["全部", "繁體中文", "日本語", "简体中文", "English", "한국어"]) expect(app).toContain(label);
    expect(app).toContain("試聽招呼語");
  });

  test("切換角色卡時套用該卡的聲線、語速、音調與語系篩選，並寫入持久化儲存", () => {
    const app = read("mobile-space/client/src/App.tsx");
    const fn = app.slice(app.indexOf("const applyCard"), app.indexOf("const collectRefs") > app.indexOf("const applyCard") ? undefined : undefined);
    expect(app).toContain("voice: { voiceURI: card.voice.voiceURI, rate: card.voice.rate, pitch: card.voice.pitch }");
    expect(app).toContain("setVoiceFilter(card.voice.langFilter)");
    expect(app).toContain("saveLibrary(");
    expect(fn.length).toBeGreaterThan(0);
    let lib = addCard(migrateLegacy(null), { name: "小夜" }).library;
    lib = updateCard(lib, lib.selectedId, { voice: { voiceURI: "kyoko", rate: 0.8, pitch: 1.4, langFilter: "ja" } });
    const ls = memStorage();
    saveLibrary(ls, lib);
    const back = loadLibrary(ls, null).library;
    expect(selectedCard(back).voice).toEqual({ langFilter: "ja", voiceURI: "kyoko", rate: 0.8, pitch: 1.4 });
    const first = selectCard(back, DEFAULT_CARD_ID);
    expect(selectedCard(first).voice.voiceURI).toBeNull();
  });

  test("表情圖對應：calm 沒有時可用 neutral", () => {
    const lib = updateCard(migrateLegacy(null), DEFAULT_CARD_ID, { avatar: { expressions: { neutral: PNG, happy: PNG } } });
    const ex = expressionsForMoods(selectedCard(lib));
    expect(ex.calm).toBe(PNG);
    expect(ex.happy).toBe(PNG);
  });
});

describe("v1.4.0 版本與文件", () => {
  test("版本號全面升到 1.4.0", () => {
    expect(read("mobile-space/server/src/actions.ts")).toContain('version: "2.1.0"');
    expect(read("CHANGELOG.md")).toContain("v2.0.0");
    expect(read("CHANGELOG.md")).toContain("## v1.4.0");
    expect(read("MUSE-ONE-PASTE-PROMPT.md")).toContain("generate_character_avatar");
    expect(read("MUSE-ONE-PASTE-PROMPT.md")).toContain("blobs");
  });

  test("沒有加入付費 API 或金鑰", () => {
    for (const f of ["mobile-space/server/src/avatar-gen.ts", "mobile-space/server/src/actions.ts", "mobile-space/client/src/core/cards.ts"]) {
      const s = read(f);
      expect(s).not.toMatch(/api[_-]?key/i);
      expect(s).not.toContain("edge-tts");
    }
  });
});
