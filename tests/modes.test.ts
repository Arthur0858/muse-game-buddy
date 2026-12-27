// 小步陪玩 v1.2.0：三場景切換、舊設定 fallback、daily／life_assist 鏡頭與自動插話規則、三場景提示詞差異、專注提醒狀態機。
// 執行：bun test tests/
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import {
  COMPANION_MODES,
  MODE_LABELS,
  autoPathAllowed,
  autoWatchAllowedNow,
  focusRemainingMs,
  focusReminderText,
  initialFocus,
  modePolicy,
  normalizeMode,
  planModeSwitch,
  restartFocus,
  setFocusMinutes,
  tickFocus,
} from "../mobile-space/client/src/core/modes";
import { DEFAULT_CHARACTER, STORAGE_KEY, characterForServer, loadCharacter, normalizeCharacter, saveCharacter } from "../mobile-space/client/src/core/character";
import { buildTurnPayload } from "../mobile-space/client/src/core/payload";
import { buddyPrompt, companionPrompt, normalizeMode as serverNormalizeMode } from "../mobile-space/server/src/prompt";

const readJson = (rel: string) => JSON.parse(readFileSync(new URL(rel, import.meta.url), "utf8"));
const memStorage = (initial: Record<string, string> = {}) => {
  const m = { ...initial };
  return {
    getItem: (k: string) => (k in m ? m[k] : null),
    setItem: (k: string, v: string) => {
      m[k] = v;
    },
    dump: () => m,
  };
};
const jpeg = "A".repeat(4000);

describe("v1.2.0：場景模式正規化與舊設定相容", () => {
  test("三種場景，預設 gaming", () => {
    expect(COMPANION_MODES).toEqual(["gaming", "daily", "life_assist"]);
    expect(DEFAULT_CHARACTER.mode).toBe("gaming");
    expect(DEFAULT_CHARACTER.focusMinutes).toBe(0);
  });
  test("沒寫 mode、null、未知值都回到 gaming", () => {
    for (const v of [undefined, null, "", "GAMING", "study", 3, {}]) {
      expect(normalizeMode(v)).toBe("gaming");
      expect(serverNormalizeMode(v as any)).toBe("gaming");
    }
    expect(normalizeMode("daily")).toBe("daily");
    expect(normalizeMode("life_assist")).toBe("life_assist");
  });
  test("v1.1.0 存在 localStorage 的舊設定（沒有 mode）載入後是 gaming，其他欄位保留", () => {
    const old = { name: "阿光", presetId: "snark", avatarDataUrl: null, displayMode: "voice-only", language: "ja", voice: { voiceURI: null, rate: 1.1, pitch: 1 } };
    const st = memStorage({ [STORAGE_KEY]: JSON.stringify(old) });
    const c = loadCharacter(st);
    expect(c.mode).toBe("gaming");
    expect(c.focusMinutes).toBe(0);
    expect(c.name).toBe("阿光");
    expect(c.presetId).toBe("snark");
    expect(c.language).toBe("ja");
    expect(c.voice.rate).toBe(1.1);
  });
  test("更舊的 v1.0.0 設定（沒有 language 也沒有 mode）同時補 auto 與 gaming", () => {
    const c = normalizeCharacter({ name: "小步", presetId: "gentle" });
    expect(c.language).toBe("auto");
    expect(c.mode).toBe("gaming");
  });
  test("場景會存回本機，重新載入仍是同一個場景；壞的 focusMinutes 回到 0", () => {
    const st = memStorage();
    saveCharacter(st, { ...DEFAULT_CHARACTER, mode: "life_assist", focusMinutes: 25 });
    const c = loadCharacter(st);
    expect(c.mode).toBe("life_assist");
    expect(c.focusMinutes).toBe(25);
    expect(normalizeCharacter({ focusMinutes: 30 }).focusMinutes).toBe(0);
    expect(normalizeCharacter({ mode: "daily", focusMinutes: "45" }).focusMinutes).toBe(45);
  });
  test("送給伺服器的角色欄位帶 mode", () => {
    expect(characterForServer({ ...DEFAULT_CHARACTER, mode: "daily" }).mode).toBe("daily");
    expect(characterForServer(normalizeCharacter({ name: "小步" })).mode).toBe("gaming");
  });
  test("schema 與預設角色：mode 列舉三種、預設 gaming、非必填", () => {
    const schema = readJson("../shared/character.schema.json");
    expect(schema.properties.mode.enum).toEqual(["gaming", "daily", "life_assist"]);
    expect(schema.properties.mode.default).toBe("gaming");
    expect(schema.required).not.toContain("mode");
    expect(schema.properties.focusMinutes.enum).toEqual([0, 25, 45]);
    expect(readJson("../mobile-space/server/src/character.json").mode).toBe("gaming");
  });
  test("SQLite schema 沒有新增欄位，mode 不需要 migration", () => {
    for (const f of ["schema.ts"]) {
      const now = readFileSync(new URL("../mobile-space/server/src/" + f, import.meta.url), "utf8");
      const before = readFileSync(new URL("./fixtures/v1.1.0/server/" + f, import.meta.url), "utf8");
      expect(now).toBe(before);
    }
    for (const f of ["0003_muse_game_buddy.sql", "0004_muse_game_buddy_v1.sql"]) {
      const now = readFileSync(new URL("../mobile-space/drizzle/" + f, import.meta.url), "utf8");
      const before = readFileSync(new URL("./fixtures/v1.1.0/drizzle/" + f, import.meta.url), "utf8");
      expect(now).toBe(before);
    }
    const actions = readFileSync(new URL("../mobile-space/server/src/actions.ts", import.meta.url), "utf8");
    expect(actions).toContain('version: "2.1.0"');
    expect(actions).toContain("const mode = normalizeMode(args.mode);");
  });
});

describe("v1.2.0：三場景切換規則", () => {
  test("gaming 保留自動陪看按鈕與原本三顆按鈕文字", () => {
    const p = modePolicy("gaming");
    expect(p.autoWatchAllowed).toBe(true);
    expect(p.buttons.third.kind).toBe("auto-watch");
    expect([p.buttons.talk.label, p.buttons.look.label, p.buttons.third.label]).toEqual(["語音／聊聊", "看一下畫面", "自動陪看"]);
  });
  test("daily 強制關閉自動陪看、預設不開鏡頭、手動看圖是單次拍照", () => {
    const p = modePolicy("daily");
    expect(p.autoWatchAllowed).toBe(false);
    expect(p.autoWatchDefaultOn).toBe(false);
    expect(p.cameraDefaultOn).toBe(false);
    expect(p.oneShotCamera).toBe(true);
    expect(p.manualLookAllowed).toBe(true);
    expect(p.buttons.look.label).toBe("拍一張給你看");
    expect(p.buttons.talk.label).toBe("語音／聊聊");
    expect(p.buttons.third.kind).toBe("mute");
    expect(autoWatchAllowedNow("daily", true)).toBe(false);
    expect(autoPathAllowed("daily")).toBe(false);
  });
  test("life_assist 關閉自動插話，但允許手動看圖，並提供專注提醒", () => {
    const p = modePolicy("life_assist");
    expect(p.autoWatchAllowed).toBe(false);
    expect(p.manualLookAllowed).toBe(true);
    expect(p.oneShotCamera).toBe(false);
    expect(p.focusTimerAvailable).toBe(true);
    expect(p.buttons.look.label).toBe("看一下畫面");
    expect(autoWatchAllowedNow("life_assist", true)).toBe(false);
    expect(autoWatchAllowedNow("gaming", true)).toBe(true);
    expect(autoWatchAllowedNow("gaming", false)).toBe(false);
  });
  test("舊設定沒有 mode 時，規則等同 gaming", () => {
    expect(modePolicy(undefined)).toEqual(modePolicy("gaming"));
  });
  test("從 gaming 切到 daily：停自動陪看並關鏡頭", () => {
    const plan = planModeSwitch("gaming", "daily", { cameraOn: true, autoWatchOn: true });
    expect(plan.changed).toBe(true);
    expect(plan.stopAutoWatch).toBe(true);
    expect(plan.stopCamera).toBe(true);
    expect(plan.keepFocusTimer).toBe(false);
  });
  test("切到 life_assist：停自動陪看，鏡頭不強制關（留給手動看圖）", () => {
    const plan = planModeSwitch("gaming", "life_assist", { cameraOn: true, autoWatchOn: true });
    expect(plan.stopAutoWatch).toBe(true);
    expect(plan.stopCamera).toBe(false);
  });
  test("切回 gaming 不自動開鏡頭；同一場景不動作", () => {
    const plan = planModeSwitch("daily", "gaming", { cameraOn: false, autoWatchOn: false });
    expect(plan.stopCamera).toBe(false);
    expect(plan.stopAutoWatch).toBe(false);
    expect(planModeSwitch("daily", "daily").changed).toBe(false);
  });
  test("三段切換列標籤", () => {
    expect(COMPANION_MODES.map((m) => MODE_LABELS[m].icon + " " + MODE_LABELS[m].label)).toEqual(["🎮 電玩陪玩", "💬 日常閒聊", "☕ 生活陪做"]);
  });
});

describe("v1.2.0：payload 依場景擋掉自動插話", () => {
  test("gaming 自動陪看照常送圖", () => {
    const r = buildTurnPayload({ path: "auto", imageBase64: jpeg, character: { ...DEFAULT_CHARACTER, mode: "gaming" } });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.payload.mode).toBe("gaming");
  });
  test("舊角色物件沒有 mode 時 payload 帶 gaming", () => {
    const { mode: _m, focusMinutes: _f, ...old } = DEFAULT_CHARACTER;
    const r = buildTurnPayload({ path: "auto", imageBase64: jpeg, character: old as any });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.payload.mode).toBe("gaming");
  });
  test("daily 與 life_assist 拒絕 auto 路徑", () => {
    for (const mode of ["daily", "life_assist"] as const) {
      const r = buildTurnPayload({ path: "auto", imageBase64: jpeg, character: { ...DEFAULT_CHARACTER, mode } });
      expect(r.ok).toBe(false);
    }
  });
  test("life_assist 手動看圖（look）照常附圖；daily 聊天走快路徑不附圖", () => {
    const look = buildTurnPayload({ path: "look", imageBase64: jpeg, character: { ...DEFAULT_CHARACTER, mode: "life_assist" } });
    expect(look.ok).toBe(true);
    if (look.ok) {
      expect(look.payload.imageBase64).toBe(jpeg);
      expect(look.payload.mode).toBe("life_assist");
    }
    const chat = buildTurnPayload({ path: "chat", text: "今天好累", imageBase64: jpeg, character: { ...DEFAULT_CHARACTER, mode: "daily" } });
    expect(chat.ok).toBe(true);
    if (chat.ok) {
      expect(chat.payload.imageBase64).toBe(null);
      expect(chat.payload.mode).toBe("daily");
    }
  });
});

describe("v1.2.0：三場景提示詞差異", () => {
  const base = { turnId: 5, userText: "", hasAudio: false };
  const gaming = buddyPrompt({ ...base, trigger: "gate-pause", path: "auto", hasImage: true });
  const gamingExplicit = buddyPrompt({ ...base, trigger: "gate-pause", path: "auto", hasImage: true, mode: "gaming" });
  const daily = buddyPrompt({ ...base, trigger: "chat", path: "chat", hasImage: false, userText: "今天好累", mode: "daily" });
  const life = buddyPrompt({ ...base, trigger: "look", path: "look", hasImage: true, mode: "life_assist" });

  test("沒帶 mode 的提示詞等同 gaming，且保留 v1.1.0 遊戲陪玩用語", () => {
    expect(gaming).toBe(gamingExplicit);
    expect(gaming).toContain("扮演陪玩家打電動的朋友");
    expect(gaming).toContain("玩家在激戰時不要插話");
    expect(gaming).not.toContain("場景模式：");
  });
  test("daily 改為傾聽、自然接話、溫暖陪伴，不硬給攻略", () => {
    expect(daily).toContain("場景模式：daily（日常閒聊）");
    expect(daily).toContain("傾聽");
    expect(daily).toContain("溫暖陪伴");
    expect(daily).toContain("不要硬給攻略");
    expect(daily).not.toContain("玩家在激戰時不要插話");
    expect(daily).not.toContain("看你玩遊戲的朋友");
  });
  test("life_assist 針對日常視覺與實作協助", () => {
    expect(life).toContain("場景模式：life_assist（生活陪做）");
    expect(life).toContain("做菜熟度");
    expect(life).toContain("穿搭");
    expect(life).toContain("整理");
    expect(life).toContain("題目");
    expect(life).toContain("不會自動插話");
    expect(life).toContain("主動按了「看一下畫面」");
  });
  test("三種場景提示詞互不相同", () => {
    expect(new Set([gaming, daily, life]).size).toBe(3);
  });
  test("daily／life_assist 仍保留多語音語言規則", () => {
    const d = buddyPrompt({ ...base, trigger: "chat", path: "chat", hasImage: false, userText: "hello", mode: "daily", language: "auto", browserLanguage: "en-US" });
    expect(d).toContain("語言模式：auto");
    expect(d).toContain("跟隨玩家這次輸入或語音的語言");
    const l = companionPrompt("小步", "calm", { mode: "life_assist", language: "ja" });
    expect(l).toContain("日本語");
    expect(l).toContain("個性預設：冷靜軍師");
  });
  test("未知 mode 的提示詞回到 gaming", () => {
    expect(buddyPrompt({ ...base, trigger: "gate-pause", path: "auto", hasImage: true, mode: "weird" })).toBe(gaming);
  });
});

describe("v1.2.0：專注／休息提醒狀態機", () => {
  const MIN = 60_000;
  test("關閉時永遠不提醒", () => {
    const s = initialFocus(0, 0);
    expect(s.phase).toBe("off");
    expect(tickFocus(s, 999 * MIN, false).remind).toBe(false);
    expect(setFocusMinutes("abc", 0).phase).toBe("off");
  });
  test("25 分鐘前不提醒，時間到且空閒就提醒一次", () => {
    let s = initialFocus(25, 1000);
    expect(s.phase).toBe("running");
    let r = tickFocus(s, 1000 + 24 * MIN, false);
    expect(r.remind).toBe(false);
    expect(r.state.phase).toBe("running");
    expect(focusRemainingMs(r.state, 1000 + 24 * MIN)).toBe(MIN);
    r = tickFocus(r.state, 1000 + 25 * MIN, false);
    expect(r.remind).toBe(true);
    expect(r.state.phase).toBe("reminded");
    const again = tickFocus(r.state, 1000 + 40 * MIN, false);
    expect(again.remind).toBe(false);
  });
  test("時間到但使用者正在說話或播報時先等，空閒後才提醒", () => {
    let r = tickFocus(initialFocus(45, 0), 45 * MIN, true);
    expect(r.remind).toBe(false);
    expect(r.deferred).toBe(true);
    expect(r.state.phase).toBe("due");
    r = tickFocus(r.state, 46 * MIN, true);
    expect(r.remind).toBe(false);
    r = tickFocus(r.state, 47 * MIN, false);
    expect(r.remind).toBe(true);
  });
  test("再一輪會重新計時；切成關閉會停止", () => {
    const done = tickFocus(initialFocus(25, 0), 25 * MIN, false).state;
    const re = restartFocus(done, 30 * MIN);
    expect(re.phase).toBe("running");
    expect(focusRemainingMs(re, 30 * MIN)).toBe(25 * MIN);
    expect(setFocusMinutes(0, 0).phase).toBe("off");
    expect(setFocusMinutes(45, 0).minutes).toBe(45);
  });
  test("提醒文字跟隨語言模式，auto 時跟隨瀏覽器語系", () => {
    expect(focusReminderText(25, "zh-TW")).toContain("休息");
    expect(focusReminderText(25, "en")).toMatch(/break|rest/);
    expect(focusReminderText(25, "ja")).toContain("休");
    expect(focusReminderText(25, "ko")).toContain("쉬");
    expect(focusReminderText(25, "auto", "en-US")).toMatch(/break|rest/);
    expect(focusReminderText(0, "zh-TW")).toBe("");
  });
});
