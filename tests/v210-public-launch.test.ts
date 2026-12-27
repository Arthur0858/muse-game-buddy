// 小步陪玩 v2.1.0：對外推廣前 10 輪百倍優化綜合單元測試。
import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "fs";
import { resolve } from "path";
import {
  APP_VERSION,
  buildInPlaceUpgradePrompt,
  checkLatestRelease,
  compareSemver,
  GITHUB_REPO,
} from "../mobile-space/client/src/core/upgrade";
import { getQuickDemoTurn, isFirstRun, markOnboarded } from "../mobile-space/client/src/core/onboarding";
import {
  decodeCardShareCode,
  encodeCardShareCode,
  getLocalizedBuiltinTemplates,
  SHARE_CODE_PREFIX,
} from "../mobile-space/client/src/core/share-card";
import {
  addMemoryNote,
  clearCompanionMemory,
  defaultMemory,
  formatMemoryContext,
  loadCompanionMemory,
  MAX_MEMORY_NOTES,
  saveCompanionMemory,
} from "../mobile-space/client/src/core/memory";
import {
  buildAnonymizedDiagnostics,
  safeJsonParse,
  safeStorageSet,
} from "../mobile-space/client/src/core/diagnostics";
import {
  AUTO_WATCH_ECO_AFTER_MS,
  DEFAULT_GATE_RULES,
  effectiveRulesWithEco,
  shouldSuggestBatterySaver,
} from "../mobile-space/client/src/core/gate";
import { autoPickVoiceForUiLocale } from "../mobile-space/client/src/core/speech";
import { V210_I18N, t210, type V210Key } from "../mobile-space/client/src/core/i18n-v210";
import { UI_LOCALES } from "../mobile-space/client/src/core/i18n";
import { buddyPrompt } from "../mobile-space/server/src/prompt";
import { generateCharacterAvatar, clearSpecCache } from "../mobile-space/server/src/avatar-gen";

const ROOT = resolve(import.meta.dir, "..");
const readRoot = (p: string) => readFileSync(resolve(ROOT, p), "utf8");

function memStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, v); },
    removeItem: (k: string) => { map.delete(k); },
  };
}

describe("v2.1.0 Round 1：半自動一鍵升級", () => {
  test("semver 比對正確", () => {
    expect(compareSemver("2.2.0", "2.1.0")).toBeGreaterThan(0);
    expect(compareSemver("v2.1.0", "2.1.0")).toBe(0);
    expect(compareSemver("2.0.1", "2.1.0")).toBeLessThan(0);
  });

  test("五語原地升級指令皆包含公開 repo 與保留資料要求", () => {
    for (const loc of UI_LOCALES) {
      const p = buildInPlaceUpgradePrompt(loc, APP_VERSION, "2.2.0");
      expect(p).toContain(GITHUB_REPO);
      expect(p).toContain("xiaobu-buddy-cards-v1");
      expect(p).toContain("blobs");
      expect(p).toContain("v2.2.0");
    }
  });

  test("檢查 GitHub Release：有新版、已是最新、以及 CSP/離線靜默降級皆不拋錯", async () => {
    const rNew = await checkLatestRelease("2.1.0", {
      fetchFn: async () => ({ ok: true, status: 200, json: async () => ({ tag_name: "v2.2.0", html_url: "https://github.com/Arthur0858/muse-game-buddy/releases/tag/v2.2.0" }) }),
    });
    expect(rNew.status).toBe("update_available");
    expect(rNew.latestVersion).toBe("2.2.0");

    const rSame = await checkLatestRelease("2.1.0", {
      fetchFn: async () => ({ ok: true, status: 200, json: async () => ({ tag_name: "v2.1.0" }) }),
    });
    expect(rSame.status).toBe("up_to_date");

    const rBlocked = await checkLatestRelease("2.1.0", {
      fetchFn: async () => { throw new Error("Refused to connect by CSP"); },
    });
    expect(rBlocked.status).toBe("unavailable");
  });
});

describe("v2.1.0 Round 2：10 秒零權限即刻體驗", () => {
  test("五語 × 四種個性皆有即刻試聊示範回合", () => {
    for (const loc of UI_LOCALES) {
      for (const preset of ["hotblood", "gentle", "snark", "calm"] as const) {
        const turn = getQuickDemoTurn(loc, preset);
        expect(turn.userPrompt.length).toBeGreaterThan(2);
        expect(turn.replyText.length).toBeGreaterThan(5);
      }
    }
  });

  test("首開狀態讀寫正確", () => {
    const st = memStorage();
    expect(isFirstRun(st)).toBe(true);
    markOnboarded(st);
    expect(isFirstRun(st)).toBe(false);
  });
});

describe("v2.1.0 Round 3：角色卡精簡分享碼與五語內建範本", () => {
  test("編解碼往返一致，且絕不含圖片與 voiceURI", () => {
    const code = encodeCardShareCode({
      name: "小步測試",
      presetId: "snark",
      persona: "愛吐槽但很罩",
      greeting: "來打王囉",
      stylePrompt: "日系動漫風短髮",
      voice: { langFilter: "ja", voiceURI: "secret-local-device-voice", rate: 1.15, pitch: 1.05 },
    });
    expect(code.startsWith(SHARE_CODE_PREFIX)).toBe(true);
    expect(code).not.toContain("secret-local-device-voice");
    expect(code.length).toBeLessThan(600);

    const decoded = decodeCardShareCode(code);
    expect(decoded.ok).toBe(true);
    if (decoded.ok) {
      expect(decoded.draft.name).toBe("小步測試");
      expect(decoded.draft.presetId).toBe("snark");
      expect(decoded.draft.voice.langFilter).toBe("ja");
      expect(decoded.draft.voice.rate).toBe(1.15);
    }
  });

  test("拒絕空字串、錯前綴、損壞編碼與超長字串", () => {
    expect(decodeCardShareCode("").ok).toBe(false);
    expect(decodeCardShareCode("BAD:abc").ok).toBe(false);
    expect(decodeCardShareCode("XBC1:!!!notbase64!!!").ok).toBe(false);
    expect(decodeCardShareCode("XBC1:" + "a".repeat(5000)).ok).toBe(false);
  });

  test("4 張內建範本支援五語在地化", () => {
    for (const loc of UI_LOCALES) {
      const list = getLocalizedBuiltinTemplates(loc);
      expect(list.length).toBe(4);
      for (const tpl of list) {
        expect(tpl.name.length).toBeGreaterThan(1);
        expect(tpl.tagline.length).toBeGreaterThan(3);
      }
    }
  });
});

describe("v2.1.0 Round 4：表情鎖定 forceRefreshSpec 快取重抽", () => {
  test("forceRefreshSpec 為 true 時強制重抽視覺規格書", async () => {
    clearSpecCache();
    let visionCalls = 0;
    const fakePng = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 1]);
    const ctx: Record<string, unknown> = {
      blobs: {
        put: async (k: string) => k,
        getUrl: async (k: string) => `./blobs/${k}`,
      },
      inference: {
        generateImage: async () => ({ bytes: fakePng, contentType: "image/png" }),
        describeImage: async () => {
          visionCalls += 1;
          return `short brown hair anime girl v${visionCalls}`;
        },
      },
    };
    const base = {
      cardId: "card-refresh-test",
      name: "小步",
      stylePrompt: "anime",
      mood: "happy" as const,
      referenceImageDataUrl: "data:image/jpeg;base64,/9j/4AAQSkZJRg==",
      lockCharacterIdentity: true,
    };
    const r1 = await generateCharacterAvatar(ctx, base);
    expect(r1.ok).toBe(true);
    expect(visionCalls).toBe(1);
    const r2 = await generateCharacterAvatar(ctx, { ...base, mood: "excited" });
    expect(r2.ok).toBe(true);
    expect(visionCalls).toBe(1); // 命中快取
    const r3 = await generateCharacterAvatar(ctx, { ...base, mood: "surprised", forceRefreshSpec: true });
    expect(r3.ok).toBe(true);
    expect(visionCalls).toBe(2); // 強制重抽
  });
});

describe("v2.1.0 Round 5：輕量本機陪玩記憶", () => {
  test("上限截斷、存取、清除與 buddyPrompt 注入", () => {
    const st = memStorage();
    let mem = defaultMemory();
    mem.gameTitle = "Elden Ring";
    for (let i = 0; i < 10; i++) {
      mem = addMemoryNote(mem, `Event #${i}`);
    }
    expect(mem.notes.length).toBe(MAX_MEMORY_NOTES);
    saveCompanionMemory(st, mem);
    const loaded = loadCompanionMemory(st);
    expect(loaded.gameTitle).toBe("Elden Ring");
    const summary = formatMemoryContext(loaded);
    expect(summary).toContain("Elden Ring");
    expect(summary.length).toBeLessThanOrEqual(320);

    const prompt = buddyPrompt({
      turnId: 1,
      trigger: "user-ask",
      path: "chat",
      userText: "接下來怎麼打？",
      hasImage: false,
      hasAudio: false,
      audioMime: null,
      characterName: "小步",
      presetId: "hotblood",
      memorySummary: summary,
    });
    expect(prompt).toContain("Elden Ring");

    const cleared = clearCompanionMemory(st);
    expect(cleared.gameTitle).toBe("");
    expect(cleared.notes.length).toBe(0);
  });
});

describe("v2.1.0 Round 6 & 7：自動語系配對聲線與 15 分鐘省電降頻", () => {
  test("未手動鎖定聲線時跟隨介面語系自動挑選最佳聲線", () => {
    const voices = [
      { name: "Chinese TW", lang: "zh-TW", voiceURI: "v-tw", localService: true },
      { name: "English US", lang: "en-US", voiceURI: "v-en", localService: true },
      { name: "Japanese", lang: "ja-JP", voiceURI: "v-ja", localService: true },
    ];
    expect(autoPickVoiceForUiLocale(voices, "ja", null).voice?.voiceURI).toBe("v-ja");
    expect(autoPickVoiceForUiLocale(voices, "en", null).voice?.voiceURI).toBe("v-en");
    // 已手動鎖定時不覆蓋
    expect(autoPickVoiceForUiLocale(voices, "en", "v-tw").voice?.voiceURI).toBe("v-tw");
  });

  test("自動陪看超過 15 分鐘啟動省電降頻", () => {
    const t0 = 1_000_000;
    expect(shouldSuggestBatterySaver(t0, t0 + 10 * 60_000)).toBe(false);
    expect(shouldSuggestBatterySaver(t0, t0 + AUTO_WATCH_ECO_AFTER_MS)).toBe(true);
    const eco = effectiveRulesWithEco(DEFAULT_GATE_RULES, true);
    expect(eco.cooldownMs).toBeGreaterThan(DEFAULT_GATE_RULES.cooldownMs);
  });
});

describe("v2.1.0 Round 8 & 9：開源門面、資料韌性與去識別化診斷", () => {
  test("QuotaExceededError 與壞 JSON 皆安全降級", () => {
    const badStorage = {
      setItem() {
        const err = new Error("QuotaExceededError");
        err.name = "QuotaExceededError";
        throw err;
      },
    };
    const r = safeStorageSet(badStorage, "k", "v");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.quotaExceeded).toBe(true);
    expect(safeJsonParse("{broken", { ok: 1 })).toEqual({ ok: 1 });
  });

  test("去識別化診斷報告不含任何個資或網址", () => {
    const out = buildAnonymizedDiagnostics({
      appVersion: "2.1.0",
      userAgent: "Mozilla/5.0 (Linux; Android 16; Mobile)",
      uiLocale: "en",
      sceneMode: "gaming",
      cardCount: 3,
      voiceCount: 12,
      hasSpeechSynthesis: true,
      hasGetUserMedia: true,
      hasIndexedDb: true,
      releaseCheckStatus: "unavailable",
    });
    expect(out).toContain("Version: 2.1.0");
    expect(out).toContain("Platform: Android");
    expect(out).not.toContain("http");
  });

  test("五語 V210_I18N 字典 100% 齊全", () => {
    const keys = Object.keys(V210_I18N["zh-TW"]) as V210Key[];
    for (const loc of UI_LOCALES) {
      for (const k of keys) {
        expect(t210(loc, k).length).toBeGreaterThan(0);
      }
    }
  });

  test("開源門面檔案齊備且版本一致為 2.1.0", () => {
    for (const f of [
      "README.md",
      "LICENSE",
      "SECURITY.md",
      "CONTRIBUTING.md",
      ".github/ISSUE_TEMPLATE/bug_report.md",
      ".github/ISSUE_TEMPLATE/feature_request.md",
    ]) {
      expect(existsSync(resolve(ROOT, f))).toBe(true);
    }
    expect(readRoot("LICENSE")).toContain("MIT License");
    expect(readRoot("mobile-space/server/src/actions.ts")).toContain('version: "2.1.0"');
  });
});
