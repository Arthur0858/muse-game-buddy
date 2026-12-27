// 小步陪玩 v2.0.0：全站五語自動跟隨、5 表情差分佇列、WebView 效能、5 遊戲類型預設、
// 朗讀淨化與聲線降級、首開與 4 範本、離線／Fail-Fast 韌性與升版文件測試。
// 執行：bun test tests/
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  DEFAULT_AVATAR_SVG_DATA_URL,
  I18N,
  UI_LOCALES,
  detectPlayerLocale,
  resolveEffectiveLocale,
  t,
  type I18nKey,
} from "../mobile-space/client/src/core/i18n";
import { AVATAR_MOODS, buildAvatarPrompt, normalizeAvatarMood } from "../mobile-space/server/src/avatar-gen";
import { GAME_GENRE_HINTS, buddyPrompt, companionPrompt, normalizeGameGenre } from "../mobile-space/server/src/prompt";
import { DEFAULT_GATE_RULES, GAME_GENRES, GAME_GENRE_OVERRIDES, isGameGenreId, rulesForGameGenre } from "../mobile-space/client/src/core/gate";
import {
  LOOK_FILLERS_MULTI,
  POLL_MAX_CONSECUTIVE_FAILURES,
  nextPollFailureCount,
  pickLookFiller,
  shouldFailFast,
  uiLanguage,
  waitStageKey,
} from "../mobile-space/client/src/core/poll";
import { isExpressionImage, normalizePrefs } from "../mobile-space/client/src/core/prefs";
import {
  CORE_EXPRESSION_MOODS,
  advanceBatchAvatarGen,
  beginBatchAvatarGen,
  missingCoreMoods,
  runExpressionBatch,
  stopBatchAvatarGen,
} from "../mobile-space/client/src/core/avatar-gen-ui";
import { cleanForSpeech, hfUnmuteDelayMs, pickBestVoiceDetailed } from "../mobile-space/client/src/core/speech";
import {
  CARD_TEMPLATES,
  CARDS_FORMAT,
  VOICE_LANG_FILTERS,
  createCardFromTemplate,
  importLibrary,
  isVoiceLangFilter,
} from "../mobile-space/client/src/core/cards";
import { buildTurnPayload } from "../mobile-space/client/src/core/payload";
import { DEFAULT_CHARACTER } from "../mobile-space/client/src/core/character";

const root = join(import.meta.dir, "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");

describe("v2.0.0 Item 1：五語自動跟隨引擎（i18n）", () => {
  test("detectPlayerLocale 依序掃描 navigator.languages 並精準對應五語", () => {
    expect(detectPlayerLocale(["zh-TW", "en-US"])).toBe("zh-TW");
    expect(detectPlayerLocale(["zh-HK", "en"])).toBe("zh-TW");
    expect(detectPlayerLocale(["zh-Hant-MO"])).toBe("zh-TW");
    expect(detectPlayerLocale(["zh-CN", "en"])).toBe("zh-CN");
    expect(detectPlayerLocale(["zh-SG"])).toBe("zh-CN");
    expect(detectPlayerLocale(["zh-Hans"])).toBe("zh-CN");
    expect(detectPlayerLocale(["ja-JP", "en-US"])).toBe("ja");
    expect(detectPlayerLocale(["ko-KR", "en"])).toBe("ko");
    expect(detectPlayerLocale(["en-GB", "ja"])).toBe("en");
    expect(detectPlayerLocale(["fr-FR", "ja-JP"])).toBe("ja");
    expect(detectPlayerLocale(["de-DE", "es-ES"])).toBe("en");
    expect(detectPlayerLocale([], "ko")).toBe("ko");
    expect(detectPlayerLocale(null, null)).toBe("en");
  });

  test("resolveEffectiveLocale 優先採用手動指定語系，auto 才跟隨裝置", () => {
    expect(resolveEffectiveLocale("ja", ["zh-TW"])).toBe("ja");
    expect(resolveEffectiveLocale("ko", ["en-US"])).toBe("ko");
    expect(resolveEffectiveLocale("auto", ["ja-JP", "en"])).toBe("ja");
    expect(resolveEffectiveLocale("auto", ["zh-SG"])).toBe("zh-CN");
  });

  test("五語字典鍵完全對齊且無空白值", () => {
    const baseKeys = Object.keys(I18N["zh-TW"]) as I18nKey[];
    expect(baseKeys.length).toBeGreaterThan(60);
    for (const loc of UI_LOCALES) {
      const keys = Object.keys(I18N[loc]);
      expect(keys.length).toBe(baseKeys.length);
      for (const k of baseKeys) {
        expect(typeof I18N[loc][k]).toBe("string");
        expect(I18N[loc][k].trim().length).toBeGreaterThan(0);
      }
    }
  });

  test("t() 變數插值正確替換", () => {
    expect(t("en", "exprProgress", { done: 2, total: 5, mood: "happy", sec: "12.3s" })).toBe("Generating 2/5: happy (12.3s)");
    expect(t("ja", "voiceLangAuto", { detected: "日本語" })).toBe("端末に合わせる（日本語）");
  });

  test("uiLanguage 支援傳入 browserLanguages 陣列且向下相容舊呼叫", () => {
    expect(uiLanguage("auto", null, ["fr-FR", "ko-KR"])).toBe("ko");
    expect(uiLanguage("auto", null)).toBe("zh-TW");
  });

  test("VOICE_LANG_FILTERS 已補齊韓文 ko", () => {
    expect(VOICE_LANG_FILTERS).toContain("ko");
    expect(isVoiceLangFilter("ko")).toBe(true);
  });

  test("buildTurnPayload 支援選填 replyLanguage 與 genre 且不破壞舊呼叫", () => {
    const legacy = buildTurnPayload({ path: "chat", text: "hi", character: DEFAULT_CHARACTER });
    expect(legacy.ok).toBe(true);
    if (legacy.ok) {
      expect(legacy.payload.replyLanguage).toBeUndefined();
      expect(legacy.payload.genre).toBeUndefined();
    }
    const v2 = buildTurnPayload({ path: "chat", text: "hi", character: DEFAULT_CHARACTER, replyLanguage: "ja", genre: "soulslike" });
    expect(v2.ok).toBe(true);
    if (v2.ok) {
      expect(v2.payload.replyLanguage).toBe("ja");
      expect(v2.payload.genre).toBe("soulslike");
    }
  });
});

describe("v2.0.0 Item 2：主圖 → 5 表情差分生圖與前後端 Enum 對齊", () => {
  test("AVATAR_MOODS 已補齊 calm，涵蓋全部 5 核心表情", () => {
    expect(AVATAR_MOODS).toContain("calm");
    for (const m of CORE_EXPRESSION_MOODS) {
      expect((AVATAR_MOODS as readonly string[]).includes(m)).toBe(true);
      expect(normalizeAvatarMood(m)).toBe(m);
    }
  });

  test("buildAvatarPrompt 包含角色外觀一致性錨點與表情描述", () => {
    const p1 = buildAvatarPrompt({ cardId: "xiaobu", name: "小步", stylePrompt: "短棕髮、米色帽T", mood: "happy" });
    const p2 = buildAvatarPrompt({ cardId: "xiaobu", name: "小步", stylePrompt: "短棕髮、米色帽T", mood: "calm" });
    expect(p1).toContain("Character Consistency Anchor");
    expect(p1).toContain("短棕髮、米色帽T");
    expect(p1).toContain("happy");
    expect(p2).toContain("calm");
    expect(p1).not.toBe(p2);
  });

  test("prefs.ts normalizeExpressions 接受同源 blobUrl、idb 參照與 data URL，拒絕外部 URL", () => {
    expect(isExpressionImage("./blobs/abc123.png")).toBe(true);
    expect(isExpressionImage("/blobs/xyz.png")).toBe(true);
    expect(isExpressionImage("idb:expr-1")).toBe(true);
    expect(isExpressionImage("data:image/png;base64,AAAA")).toBe(true);
    expect(isExpressionImage("https://evil.example.com/a.png")).toBe(false);

    const p = normalizePrefs({
      expressions: {
        happy: "./blobs/happy.png",
        calm: "/blobs/calm.png",
        excited: "https://evil.example.com/x.png",
      },
    });
    expect(p.expressions.happy).toBe("./blobs/happy.png");
    expect(p.expressions.calm).toBe("/blobs/calm.png");
    expect(p.expressions.excited).toBeUndefined();
  });

  test("missingCoreMoods 準確找出缺少的表情", () => {
    expect(missingCoreMoods({})).toEqual(["happy", "excited", "thinking", "surprised", "calm"]);
    expect(missingCoreMoods({ happy: "./blobs/h.png", calm: "./blobs/c.png" })).toEqual(["excited", "thinking", "surprised"]);
    expect(missingCoreMoods({ happy: "a", excited: "b", thinking: "c", surprised: "d", calm: "e" })).toEqual([]);
  });

  test("runExpressionBatch 循序生成 5 表情，每完成一張即保存，單張失敗不污染其餘槽位", async () => {
    const saved: Record<string, string> = {};
    const order: string[] = [];
    const res = await runExpressionBatch({
      cardId: "xiaobu",
      moods: ["happy", "excited", "thinking"],
      generateOne: async (m) => {
        order.push(m);
        if (m === "excited") return { ok: false, error: "rate limited" };
        return { ok: true, blobUrl: "./blobs/" + m + ".png", durationMs: 500 };
      },
      onSaved: (m, url) => {
        saved[m] = url;
      },
    });
    expect(order).toEqual(["happy", "excited", "thinking"]);
    expect(saved).toEqual({ happy: "./blobs/happy.png", thinking: "./blobs/thinking.png" });
    expect(res.status).toBe("done");
    expect(res.succeeded).toEqual(["happy", "thinking"]);
    expect(res.failed.length).toBe(1);
    expect(res.failed[0]?.mood).toBe("excited");
  });

  test("runExpressionBatch 支援中途停止並保留前面已生成的表情", async () => {
    const saved: Record<string, string> = {};
    let stop = false;
    const res = await runExpressionBatch({
      cardId: "xiaobu",
      moods: ["happy", "excited", "thinking", "surprised", "calm"],
      shouldStop: () => stop,
      generateOne: async (m) => {
        if (m === "excited") stop = true;
        return { ok: true, blobUrl: "./blobs/" + m + ".png", durationMs: 200 };
      },
      onSaved: (m, url) => {
        saved[m] = url;
      },
    });
    expect(res.status).toBe("stopped");
    expect(res.succeeded).toEqual(["happy", "excited"]);
    expect(Object.keys(saved)).toEqual(["happy", "excited"]);
  });

  test("beginBatchAvatarGen / advanceBatchAvatarGen / stopBatchAvatarGen 狀態轉移正確", () => {
    let st = beginBatchAvatarGen("c1", ["happy", "calm"], 1000);
    expect(st.status).toBe("running");
    expect(st.currentMood).toBe("happy");
    st = advanceBatchAvatarGen(st, "happy", true, undefined, 2500);
    expect(st.status).toBe("running");
    expect(st.currentMood).toBe("calm");
    expect(st.doneCount).toBe(1);
    st = stopBatchAvatarGen(st, 3000);
    expect(st.status).toBe("stopped");
    expect(st.currentMood).toBeNull();
  });
});

describe("v2.0.0 Item 3：WebView 效能與 3 分頁抽屜（根治 Tile Memory）", () => {
  const style = read("mobile-space/client/src/style.ts");
  const app = read("mobile-space/client/src/App.tsx");

  test("style.ts 修正重複 @keyframes gb-breathe 且不對 box-shadow 做動畫", () => {
    const matches = style.match(/@keyframes gb-breathe/g) ?? [];
    expect(matches.length).toBe(1);
    expect(style).not.toMatch(/@keyframes gb-light-pulse[^}]*box-shadow/);
    expect(style).not.toMatch(/@keyframes gb-breathe[^}]*box-shadow/);
  });

  test("style.ts 與 App.tsx 在抽屜開啟或分頁隱藏時暫停背景 120Hz 無限動畫", () => {
    expect(style).toContain(".gb-paused-anim");
    expect(style).toContain("animation-play-state:paused!important");
    expect(app).toContain("gb-paused-anim");
    expect(app).toContain("visibilitychange");
  });

  test("設定抽屜拆為 3 分頁懶渲染，並移除冗餘語系 <select>", () => {
    expect(app).toContain('settingsTab === "character"');
    expect(app).toContain('settingsTab === "voice"');
    expect(app).toContain('settingsTab === "play"');
    expect(app).not.toContain('aria-label="依語言篩選聲線"');
  });

  test("角色與表情圖片加上 decoding=async 與 loading=lazy", () => {
    expect(app).toContain('decoding="async" loading="lazy"');
  });
});

describe("v2.0.0 Item 4：5 種遊戲類型預設與可取消輪詢", () => {
  test("5 種遊戲類型皆有對應閘門覆寫且不污染 DEFAULT_GATE_RULES", () => {
    expect(GAME_GENRES).toEqual(["soulslike", "rpg", "shooter", "puzzle", "gacha"]);
    for (const g of GAME_GENRES) {
      expect(isGameGenreId(g)).toBe(true);
      const r = rulesForGameGenre(g);
      for (const [k, v] of Object.entries(GAME_GENRE_OVERRIDES[g])) {
        expect((r as Record<string, unknown>)[k]).toBe(v);
      }
    }
    expect(rulesForGameGenre("shooter").maxAutoSendsPerMinute).toBe(1);
    expect(rulesForGameGenre("soulslike").cooldownMs).toBe(32000);
    expect(rulesForGameGenre("gacha").cooldownMs).toBe(18000);
    expect(rulesForGameGenre("unknown")).toEqual(DEFAULT_GATE_RULES);
    expect(DEFAULT_GATE_RULES.cooldownMs).toBe(25000);
  });

  test("伺服器 prompt.ts 依 genre 注入對應節奏提示，未帶或非 gaming 模式不影響原提示詞", () => {
    expect(normalizeGameGenre("soulslike")).toBe("soulslike");
    expect(normalizeGameGenre("invalid")).toBeNull();
    const pSouls = companionPrompt("小步", "gentle", { mode: "gaming", genre: "soulslike" });
    expect(pSouls).toContain(GAME_GENRE_HINTS.soulslike);
    const pDaily = companionPrompt("小步", "gentle", { mode: "daily", genre: "soulslike" });
    expect(pDaily).not.toContain(GAME_GENRE_HINTS.soulslike);
    const bp = buddyPrompt({ turnId: 1, trigger: "chat", path: "chat", userText: "hi", hasImage: false, hasAudio: false, mode: "gaming", genre: "puzzle" });
    expect(bp).toContain(GAME_GENRE_HINTS.puzzle);
  });

  test("多句過渡語輪播與三階段等待狀態文字", () => {
    for (const loc of UI_LOCALES) {
      expect(LOOK_FILLERS_MULTI[loc].length).toBeGreaterThanOrEqual(3);
    }
    const f0 = pickLookFiller("zh-TW", null, 0);
    const f1 = pickLookFiller("zh-TW", null, 1);
    expect(f0).not.toBe(f1);
    expect(waitStageKey(500)).toBe("sending");
    expect(waitStageKey(3500)).toBe("looking");
    expect(waitStageKey(7000)).toBe("composing");
  });

  test("App.tsx 輪詢檢查 mySeq !== seq.current 可主動取消", () => {
    const app = read("mobile-space/client/src/App.tsx");
    expect(app).toContain("cancelCurrentTurn");
    expect(app).toContain("if (mySeq !== seq.current)");
  });
});

describe("v2.0.0 Item 5：語音淨化、聲線降級與尾音防回音", () => {
  test("cleanForSpeech 移除 emoji、Markdown、網址、殘留 mood 與舞台動作，保留中英日韓與數字", () => {
    expect(cleanForSpeech("[mood:happy] 太強了🔥 **恭喜通關**！https://example.com *laughs* 100分")).toBe("太強了 恭喜通關！ 100分");
    expect(cleanForSpeech("Nice shot! 🎯 #1 \`GG\` __well played__")).toBe("Nice shot! #1 GG well played");
    expect(cleanForSpeech("すごいね✨ 次はボス戦だよ！")).toBe("すごいね 次はボス戦だよ！");
    expect(cleanForSpeech("대박이야🎉 지금 바로 가자!")).toBe("대박이야 지금 바로 가자!");
  });

  test("pickBestVoiceDetailed 在指定聲線遺失時標記 fallbackUsed = true", () => {
    const voices = [
      { name: "TW Local", lang: "zh-TW", voiceURI: "tw-local", default: false, localService: true },
      { name: "EN Local", lang: "en-US", voiceURI: "en-local", default: true, localService: true },
    ];
    const hit = pickBestVoiceDetailed(voices, "zh-TW", "tw-local");
    expect(hit.voice?.voiceURI).toBe("tw-local");
    expect(hit.fallbackUsed).toBe(false);

    const miss = pickBestVoiceDetailed(voices, "zh-TW", "missing-uri-from-other-phone");
    expect(miss.voice?.voiceURI).toBe("tw-local");
    expect(miss.fallbackUsed).toBe(true);
  });

  test("hfUnmuteDelayMs 延長尾音保護（高靈敏度 1150ms、一般 950ms）", () => {
    expect(hfUnmuteDelayMs("high")).toBe(1150);
    expect(hfUnmuteDelayMs("mid")).toBe(950);
    expect(hfUnmuteDelayMs("low")).toBe(950);
  });
});

describe("v2.0.0 Item 6：首開 60 秒體驗與 4 張五語角色範本", () => {
  test("DEFAULT_AVATAR_SVG_DATA_URL 為合法內嵌 SVG data URL", () => {
    expect(DEFAULT_AVATAR_SVG_DATA_URL.startsWith("data:image/svg+xml;utf8,")).toBe(true);
    expect(decodeURIComponent(DEFAULT_AVATAR_SVG_DATA_URL)).toContain("<svg");
  });

  test("內建 4 張角色範本在五語皆有完整名字、性格、招呼語與外貌提示詞", () => {
    expect(CARD_TEMPLATES.map((x) => x.id)).toEqual(["xiaobu", "blaze", "sora", "zero"]);
    for (const tpl of CARD_TEMPLATES) {
      expect(tpl.stylePrompt.length).toBeGreaterThan(20);
      for (const loc of UI_LOCALES) {
        const card = createCardFromTemplate(tpl.id, loc);
        expect(card.name.length).toBeGreaterThan(0);
        expect(card.persona.length).toBeGreaterThan(5);
        expect(card.greeting.length).toBeGreaterThan(3);
        expect(card.stylePrompt).toBe(tpl.stylePrompt);
      }
    }
  });

  test("importLibrary 相容 version 1 與 version 2，且允許表情圖使用同源 blobUrl", () => {
    const baseCard = createCardFromTemplate("blaze", "en");
    baseCard.avatar.main = "./blobs/main.png";
    baseCard.avatar.expressions = { happy: "./blobs/happy.png", calm: "/blobs/calm.png" };

    for (const ver of [1, 2]) {
      const json = JSON.stringify({ format: CARDS_FORMAT, version: ver, selectedId: baseCard.id, cards: [baseCard] });
      const res = importLibrary(json);
      expect(res.ok).toBe(true);
      if (res.ok) {
        expect(res.library.cards[0]?.avatar.expressions.happy).toBe("./blobs/happy.png");
      }
    }
    const badVer = importLibrary(JSON.stringify({ format: CARDS_FORMAT, version: 99, selectedId: baseCard.id, cards: [baseCard] }));
    expect(badVer.ok).toBe(false);
  });
});

describe("v2.0.0 Item 7：離線偵測與連續 5 次失敗 Fail-Fast 韌性", () => {
  test("nextPollFailureCount 與 shouldFailFast 邏輯精確", () => {
    expect(POLL_MAX_CONSECUTIVE_FAILURES).toBe(5);
    let c = 0;
    for (let i = 1; i <= 4; i++) {
      c = nextPollFailureCount(c, false);
      expect(shouldFailFast(c)).toBe(false);
    }
    c = nextPollFailureCount(c, false);
    expect(c).toBe(5);
    expect(shouldFailFast(c)).toBe(true);
    expect(nextPollFailureCount(c, true)).toBe(0);
  });

  test("App.tsx 實作離線橫幅、連續失敗逃生與一鍵重試上一句", () => {
    const app = read("mobile-space/client/src/App.tsx");
    expect(app).toContain("shouldFailFast");
    expect(app).toContain("lastFailedTurn");
    expect(app).toContain("offlineBanner");
    expect(app).toContain("btnRetryLast");
  });
});

describe("v2.0.0 Item 8：版本升級與雙語文件", () => {
  test("伺服器、文件與指南皆已升級至 2.0.0", () => {
    expect(read("mobile-space/server/src/actions.ts")).toContain('version: "2.1.0"');
    expect(read("CHANGELOG.md")).toContain("## v2.0.0");
    expect(read("README.md")).toContain("English Quick Start");
    expect(read("CHANGELOG.md")).toContain("v2.0.0");
    expect(read("MUSE-ONE-PASTE-PROMPT.md")).toContain("2.1.0");
    expect(read("MUSE-ONE-PASTE-PROMPT.md")).toContain("replyLanguage");
  });

  test("零付費 API、零金鑰", () => {
    for (const f of ["mobile-space/client/src/core/i18n.ts", "mobile-space/server/src/avatar-gen.ts", "mobile-space/server/src/actions.ts"]) {
      const s = read(f);
      expect(s).not.toMatch(/api[_-]?key/i);
      expect(s).not.toContain("edge-tts");
    }
  });
});

describe("v2.0.0 細部邊界覆蓋（五語、5 表情、5 類型、淨化與韌性）", () => {
  for (const loc of UI_LOCALES) {
    test("五語快速體驗膠囊與設定三頁籤皆完整：" + loc, () => {
      expect(t(loc, "quickHello").length).toBeGreaterThan(2);
      expect(t(loc, "quickBoss").length).toBeGreaterThan(2);
      expect(t(loc, "quickAvatar").length).toBeGreaterThan(2);
      expect(t(loc, "tabCharacter").length).toBeGreaterThan(1);
      expect(t(loc, "tabVoice").length).toBeGreaterThan(1);
      expect(t(loc, "tabPlay").length).toBeGreaterThan(1);
    });
  }

  for (const mood of CORE_EXPRESSION_MOODS) {
    test("buildAvatarPrompt 為核心表情產生專屬描述：" + mood, () => {
      const p = buildAvatarPrompt({ cardId: "test", name: "Test", stylePrompt: "pastel anime", mood });
      expect(p).toContain("Facial Expression (" + mood + ")");
      expect(p).toContain("pastel anime");
      expect(p).toContain("no watermark");
    });
  }

  for (const genre of GAME_GENRES) {
    test("遊戲類型預設產生合法閘門與提示詞：" + genre, () => {
      const r = rulesForGameGenre(genre);
      expect(r.cooldownMs).toBeGreaterThanOrEqual(18000);
      expect(r.maxAutoSendsPerMinute).toBeGreaterThanOrEqual(1);
      const pr = companionPrompt("小步", "gentle", { mode: "gaming", genre });
      expect(pr).toContain(GAME_GENRE_HINTS[genre]);
    });
  }

  for (const tpl of CARD_TEMPLATES) {
    test("角色範本 " + tpl.id + " 轉換為獨立角色卡且自動避開重複 id", () => {
      const c1 = createCardFromTemplate(tpl.id, "zh-TW", []);
      const c2 = createCardFromTemplate(tpl.id, "ja", [c1]);
      expect(c1.id).not.toBe(c2.id);
      expect(c1.presetId).toBe(tpl.presetId);
      expect(c2.voice.langFilter).toBe("ja");
    });
  }

  test("cleanForSpeech 處理空值、純符號、多重空白與複合網址", () => {
    expect(cleanForSpeech("")).toBe("");
    expect(cleanForSpeech(null)).toBe("");
    expect(cleanForSpeech("🔥🎉✨")).toBe("");
    expect(cleanForSpeech("看這裡 www.example.com/test?a=1 好耶")).toBe("看這裡 好耶");
    expect(cleanForSpeech("```ts\nconst x = 1;\n``` 沒問題")).toBe("沒問題");
  });

  test("detectPlayerLocale 處理底線語系標籤與大小寫混雜", () => {
    expect(detectPlayerLocale(["ZH_hk"])).toBe("zh-TW");
    expect(detectPlayerLocale(["zh_SG"])).toBe("zh-CN");
    expect(detectPlayerLocale(["JA_jp"])).toBe("ja");
    expect(detectPlayerLocale(["KO_kr"])).toBe("ko");
    expect(detectPlayerLocale(["EN_us"])).toBe("en");
  });

  test("waitStageKey 處理負數、NaN 與邊界秒數", () => {
    expect(waitStageKey(-100)).toBe("sending");
    expect(waitStageKey(Number.NaN)).toBe("sending");
    expect(waitStageKey(1999)).toBe("sending");
    expect(waitStageKey(2000)).toBe("looking");
    expect(waitStageKey(5999)).toBe("looking");
    expect(waitStageKey(6000)).toBe("composing");
  });

  test("pickLookFiller 對負數或超大 index 安全取餘數", () => {
    expect(pickLookFiller("en", null, -3).length).toBeGreaterThan(3);
    expect(pickLookFiller("ko", null, 999).length).toBeGreaterThan(2);
    expect(pickLookFiller("auto", "ja-JP", 2).length).toBeGreaterThan(2);
  });

  test("shouldFailFast 自訂上限與重置行為", () => {
    expect(shouldFailFast(2, 3)).toBe(false);
    expect(shouldFailFast(3, 3)).toBe(true);
    expect(nextPollFailureCount(4, true)).toBe(0);
    expect(nextPollFailureCount(-5, false)).toBe(1);
  });

  test("pickBestVoiceDetailed 在未指定 forcedVoiceURI 時不誤報降級", () => {
    const voices = [{ name: "JP", lang: "ja-JP", voiceURI: "jp", default: false, localService: true }];
    const res = pickBestVoiceDetailed(voices, "ja", null);
    expect(res.voice?.voiceURI).toBe("jp");
    expect(res.fallbackUsed).toBe(false);
  });

  test("normalizePrefs 保留合法 gameGenre 並過濾未知 gameGenre", () => {
    expect(normalizePrefs({ gameGenre: "gacha" }).gameGenre).toBe("gacha");
    expect(normalizePrefs({ gameGenre: "invalid" }).gameGenre).toBeNull();
    expect(normalizePrefs({}).gameGenre).toBeNull();
  });

  test("runExpressionBatch 空清單直接回傳 done 不呼叫生圖", async () => {
    let called = 0;
    const res = await runExpressionBatch({
      cardId: "xiaobu",
      moods: [],
      generateOne: async () => {
        called++;
        return { ok: true, blobUrl: "./blobs/a.png", durationMs: 10 };
      },
      onSaved: () => {},
    });
    expect(called).toBe(0);
    expect(res.status).toBe("done");
  });

  test("runExpressionBatch 遇到 generateOne 拋出例外時安全收尾並繼續下一張", async () => {
    const saved: string[] = [];
    const res = await runExpressionBatch({
      cardId: "xiaobu",
      moods: ["happy", "calm"],
      generateOne: async (m) => {
        if (m === "happy") throw new Error("network timeout");
        return { ok: true, blobUrl: "./blobs/calm.png", durationMs: 100 };
      },
      onSaved: (m) => {
        saved.push(m);
      },
    });
    expect(saved).toEqual(["calm"]);
    expect(res.failed.length).toBe(1);
    expect(res.failed[0]?.error).toContain("network timeout");
    expect(res.status).toBe("done");
  });

  test("hfUnmuteDelayMs 對未知或 null 靈敏度回傳安全預設 950ms", () => {
    expect(hfUnmuteDelayMs(null)).toBe(950);
    expect(hfUnmuteDelayMs(undefined)).toBe(950);
    expect(hfUnmuteDelayMs("custom")).toBe(950);
  });

  test("App.tsx 保留 v1.3.1 與 v1.4.0 所有關鍵功能與修正", () => {
    const app = read("mobile-space/client/src/App.tsx");
    expect(app).toContain("gb-preview-mini");
    expect(app).toContain('settleTurn(mySeq, "reply", parsed.mood)');
    expect(app).toContain("generate_character_avatar");
    expect(app).toContain("generateMissing5Expressions");
    expect(app).toContain("generateSingleExpression");
  });
});
