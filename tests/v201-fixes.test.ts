// 小步陪玩 v2.0.1：表情生圖鎖定原角色、主畫面五語即時切換、單張表情狀態文案。
// 執行：bun test tests/
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { I18N, UI_LOCALES, type I18nKey } from "../mobile-space/client/src/core/i18n";
import { EXTRA_I18N } from "../mobile-space/client/src/core/i18n-extra";
import {
  CHARACTER_LOCK_PROMPT,
  REFERENCE_JPEG_QUALITY,
  REFERENCE_MAX_SIDE,
  beginExpressionGen,
  buildExpressionGenPayload,
  chooseReferenceImage,
  finishExpressionGenOk,
  type GenStatusText,
} from "../mobile-space/client/src/core/avatar-gen-ui";
import {
  buildAvatarPrompt,
  clearSpecCache,
  findImageEditor,
  generateCharacterAvatar,
  specCacheSize,
  wantsIdentityLock,
} from "../mobile-space/server/src/avatar-gen";

const root = join(import.meta.dir, "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
const app = read("mobile-space/client/src/App.tsx");
const HAN = /[\u4e00-\u9fff]/;

describe("v2.0.1 主畫面與設定抽屜五語", () => {
  const mainKeys: I18nKey[] = [
    "modeGamingLabel", "modeDailyLabel", "modeLifeLabel", "modeGamingShort", "modeDailyShort", "modeLifeShort",
    "modeGamingHint", "modeDailyHint", "modeLifeHint", "talkLabel", "talkSub", "btnLook", "btnLookDaily",
    "lookSubGaming", "autoWatchLabel", "autoWatchOnSub", "autoWatchOffSub", "hfOpen", "hfHintIdle",
    "placeholderType", "sendLabel", "tipLook", "tipDaily", "advancedSummary", "btnCompact", "btnSettings",
    "lightIdle", "quickHello", "btnSend", "moreTitle", "tabCharacter", "tabVoice", "tabPlay",
  ];

  test("主畫面所有 i18n key 在 5 種語言皆存在且非空", () => {
    for (const loc of UI_LOCALES) {
      for (const k of mainKeys) {
        expect(typeof I18N[loc][k]).toBe("string");
        expect(I18N[loc][k].trim().length).toBeGreaterThan(0);
      }
      for (const k of Object.keys(EXTRA_I18N["zh-TW"]) as I18nKey[]) {
        expect(typeof I18N[loc][k]).toBe("string");
        expect(I18N[loc][k].trim().length).toBeGreaterThan(0);
      }
    }
  });

  test("en / ja / ko 的主畫面按鈕與提示不含繁體中文", () => {
    const traditionalOnly = ["電玩陪玩", "日常閒聊", "生活陪做", "開啟免手按", "送出", "看一下畫面", "自動陪看", "進階診斷", "語音／聊聊", "打字聊聊", "更多操作", "收合預覽"];
    for (const loc of ["en", "ja", "ko"] as const) {
      for (const k of Object.keys(I18N[loc]) as I18nKey[]) {
        if (loc !== "ja" && HAN.test(I18N[loc][k]) && !["voiceLangAuto"].includes(k)) {
          // 語言名稱本身（繁體中文）允許保留原文
          expect(I18N[loc][k].replace(/繁體中文/g, "")).not.toMatch(HAN);
        }
        for (const bad of traditionalOnly) expect(I18N[loc][k]).not.toContain(bad);
      }
    }
    expect(I18N.en.sendLabel).toBe("Send");
    expect(I18N.en.hfOpen).toContain("hands-free");
    expect(I18N.ja.sendLabel).toBe("送信");
  });

  test("App 主畫面不再直接寫死繁中按鈕文案", () => {
    for (const lit of ['"打字聊聊（不附圖）"', ">\n          送出\n", "開啟免手按\"", "<summary>進階診斷</summary>", "{MODE_LABELS[m].label}", "{policy.buttons.talk.label}", "自動陪看\n"]) {
      expect(app).not.toContain(lit);
    }
    expect(app).toContain('i18nText(uiLocale, "sendLabel")');
    expect(app).toContain('i18nText(uiLocale, "hfOpen")');
    expect(app).toContain("localizedGreeting(uiLocale");
  });
});

describe("v2.0.1 表情生圖鎖定原角色", () => {
  test("主圖是同源 blobUrl 時帶 referenceImageUrl、lockCharacterIdentity 與鎖定提示", async () => {
    const p = await buildExpressionGenPayload({
      cardId: "xiaobu",
      name: "小步",
      stylePrompt: "short chestnut hair, cream hoodie",
      mood: "surprised",
      storedMain: "./blobs/characters/xiaobu/neutral-1.png",
      resolvedMain: "./blobs/characters/xiaobu/neutral-1.png",
    });
    expect(p.referenceImageUrl).toBe("./blobs/characters/xiaobu/neutral-1.png");
    expect(p.referenceImageDataUrl).toBeUndefined();
    expect(p.lockCharacterIdentity).toBe(true);
    expect(p.visualPrompt).toBe("short chestnut hair, cream hoodie");
    expect(p.lockPrompt).toBe(CHARACTER_LOCK_PROMPT);
    expect(p.lockPrompt).toContain("identical face shape, hairstyle, hair color, eye color, outfit, accessories, art style, color palette and composition");
    expect(p.lockPrompt).toContain("Only change the facial expression");
    expect(p.mood).toBe("surprised");
  });

  test("同時有 blobUrl 與 data URL 時優先 referenceImageUrl", () => {
    const c = chooseReferenceImage("./blobs/a.png", "data:image/jpeg;base64,AAAA");
    expect(c).toEqual({ kind: "url", value: "./blobs/a.png" });
    expect(chooseReferenceImage("idb:main-1", "data:image/png;base64,AAAA").kind).toBe("data");
  });

  test("主圖在 IndexedDB（data URL）時壓縮成 JPEG 並帶 referenceImageDataUrl", async () => {
    let seen: [number, number] | null = null;
    const p = await buildExpressionGenPayload({
      cardId: "c1",
      name: "A",
      stylePrompt: "",
      mood: "happy",
      storedMain: "idb:main-c1",
      resolvedMain: "data:image/png;base64,AAAA",
      compress: async (d, side, q) => {
        seen = [side, q];
        return "data:image/jpeg;base64,BBBB";
      },
    });
    expect(p.referenceImageDataUrl).toBe("data:image/jpeg;base64,BBBB");
    expect(p.referenceImageUrl).toBeUndefined();
    expect(p.lockCharacterIdentity).toBe(true);
    expect(seen).toEqual([512, 0.82]);
    expect(REFERENCE_MAX_SIDE).toBe(512);
    expect(REFERENCE_JPEG_QUALITY).toBe(0.82);
  });

  test("沒有主圖時維持原本請求，不加鎖定欄位", async () => {
    const p = await buildExpressionGenPayload({ cardId: "c1", name: "A", stylePrompt: "x", mood: "calm", storedMain: null, resolvedMain: null });
    expect(p).toEqual({ cardId: "c1", name: "A", stylePrompt: "x", mood: "calm" });
  });

  test("前端單張與批次表情生圖都改用 expressionPayload", () => {
    expect(app).toContain("const payload = await expressionPayload(card, exprMood);");
    expect(app).toContain("const payload = await expressionPayload(card, m);");
    expect(read("mobile-space/server/src/actions.ts")).toContain("referenceImageDataUrl: z.string()");
    expect(read("mobile-space/server/src/actions.ts")).toContain("lockCharacterIdentity: z.boolean().optional()");
  });

  test("伺服器提示詞在鎖定時加入 CHARACTER LOCK，未鎖定時與舊版相同", () => {
    const base = buildAvatarPrompt({ cardId: "c", name: "小步", stylePrompt: "cream hoodie", mood: "happy" });
    expect(base).not.toContain("CHARACTER LOCK");
    const locked = buildAvatarPrompt({ cardId: "c", name: "小步", stylePrompt: "cream hoodie", mood: "happy", referenceImageUrl: "./blobs/x.png", lockCharacterIdentity: true });
    expect(locked).toContain("CHARACTER LOCK");
    expect(locked).toContain("Facial Expression (happy)");
    expect(wantsIdentityLock({ mood: "neutral" })).toBe(false);
  });

  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
  function ctxWith(extra: Record<string, unknown>) {
    const store = new Map<string, Uint8Array>();
    return {
      blobs: {
        put: async (k: string, b: Uint8Array) => void store.set(k, b),
        getUrl: async (k: string) => "./blobs/" + k,
      },
      ...extra,
    };
  }

  test("有原生參考圖編輯能力時優先使用，並回報 reference-edit", async () => {
    let editArgs: unknown[] = [];
    let genCalled = 0;
    const ctx = ctxWith({
      inference: {
        editImage: async (prompt: string, ref: string) => {
          editArgs = [prompt, ref];
          return png;
        },
        generateImage: async () => {
          genCalled++;
          return png;
        },
      },
    });
    expect(findImageEditor(ctx)?.[0]).toBe("inference.editImage");
    const r = await generateCharacterAvatar(ctx, { cardId: "c1", name: "小步", stylePrompt: "", mood: "happy", referenceImageUrl: "./blobs/main.png", lockCharacterIdentity: true });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.identityLock).toBe("reference-edit");
    expect(genCalled).toBe(0);
    expect(String(editArgs[0])).toContain("CHARACTER LOCK");
    expect(editArgs[1]).toBe("./blobs/main.png");
  });

  test("只有文字生圖但有視覺模型時，抽出規格書並依角色＋參考圖快取", async () => {
    clearSpecCache();
    let visionCalls = 0;
    const prompts: string[] = [];
    const ctx = ctxWith({
      inference: {
        describeImage: async () => {
          visionCalls++;
          return { text: "short chestnut hair, amber eyes, cream hoodie, soft anime lineart" };
        },
        generateImage: async (prompt: string) => {
          prompts.push(prompt);
          return png;
        },
      },
    });
    const req = { cardId: "c2", name: "小步", stylePrompt: "", mood: "calm" as const, referenceImageUrl: "./blobs/main2.png", lockCharacterIdentity: true };
    const r1 = await generateCharacterAvatar(ctx, req);
    const r2 = await generateCharacterAvatar(ctx, { ...req, mood: "excited" });
    expect(r1.ok && r1.identityLock).toBe("vision-spec-cache");
    expect(r2.ok && r2.identityLock).toBe("vision-spec-cache");
    expect(visionCalls).toBe(1);
    expect(specCacheSize()).toBe(1);
    for (const p of prompts) expect(p).toContain("short chestnut hair, amber eyes, cream hoodie, soft anime lineart");
  });

  test("主圖生成（無參考圖）不受影響", async () => {
    const ctx = ctxWith({ inference: { generateImage: async () => png } });
    const r = await generateCharacterAvatar(ctx, { cardId: "c3", name: "小步", stylePrompt: "", mood: "neutral" });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.identityLock).toBe("none");
  });
});

describe("v2.0.1 單張表情狀態文案", () => {
  const mk = (loc: (typeof UI_LOCALES)[number]): GenStatusText => ({
    mainRunning: I18N[loc].genMainRunning,
    mainDone: (sec) => I18N[loc].genMainDone.replace("{sec}", sec),
    exprRunning: (mood) => I18N[loc].genExprRunning.replace("{mood}", mood),
    exprDone: (mood, sec) => I18N[loc].genExprDone.replace("{mood}", mood).replace("{sec}", sec),
    failed: (e) => I18N[loc].genFailed.replace("{error}", e),
  });

  test("生成中與完成時顯示目標表情名稱，不再顯示角色主圖", () => {
    const zh = mk("zh-TW");
    const running = beginExpressionGen("c", 0, I18N["zh-TW"].exprHappy, zh);
    expect(running.message).toBe("正在生成「開心」表情…");
    const done = finishExpressionGenOk(running, 15900, I18N["zh-TW"].exprHappy, zh);
    expect(done.message).toBe("已生成「開心」表情（15.9s）");
    expect(done.message).not.toContain("角色主圖");
    const en = mk("en");
    expect(beginExpressionGen("c", 0, I18N.en.exprHappy, en).message).toBe('Generating "Happy" expression…');
    expect(finishExpressionGenOk(running, 15900, I18N.en.exprSurprised, en).message).toBe('Generated "Surprised" expression (15.9s)');
    for (const loc of UI_LOCALES) {
      const m = beginExpressionGen("c", 0, I18N[loc].exprSurprised, mk(loc)).message;
      expect(m).toContain(I18N[loc].exprSurprised);
      expect(m).not.toContain("角色主圖");
    }
  });

  test("App 單張表情生圖使用 beginExpressionGen 與 finishExpressionGenOk", () => {
    expect(app).toContain("setAvatarGen(beginExpressionGen(card.id, t0, moodLabel, genText));");
    expect(app).toContain("setAvatarGen(finishExpressionGenOk(avatarGenRef.current, checked.durationMs, moodLabel, genText));");
  });
});

describe("v2.0.1 版本", () => {
  test("版本號、文件與指南皆為 2.0.1", () => {
    expect(read("mobile-space/server/src/actions.ts")).toContain('version: "2.1.0"');
    expect(read("CHANGELOG.md")).toContain("## v2.1.0");
    expect(read("README.md")).toContain("v2.1.0");
    expect(read("MUSE-ONE-PASTE-PROMPT.md")).toContain("2.1.0");
    expect(read("MUSE-ONE-PASTE-PROMPT.md")).toContain("referenceImageDataUrl");
    expect(read("MUSE-ONE-PASTE-PROMPT.md")).toContain("lockCharacterIdentity");
  });
});
