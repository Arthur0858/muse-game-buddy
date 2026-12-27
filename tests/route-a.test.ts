// 小步陪玩 v1.3.0 路線 A：極簡 HUD 偏好、看圖等待回饋、情緒前綴、免手按 VAD、語音快捷詞、裝置端辨識設定。
// 執行：bun test tests/
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  AdaptiveVad,
  clampPauseSec,
  MAX_UTTERANCE_MS,
  MIN_VOICE_DB,
  NO_SPEECH_PAUSE_MS,
  PAUSE_DEFAULT_SEC,
  rmsToDb,
  SENSE_ABOVE_FLOOR_DB,
  VOICE_START_MS,
} from "../mobile-space/client/src/core/vad";
import { parseVoiceCommand } from "../mobile-space/client/src/core/commands";
import { parseMood, pickExpression, normalizeExpressions } from "../mobile-space/client/src/core/mood";
import { lookFiller, pollDelayMs, uiLanguage, waitedSeconds } from "../mobile-space/client/src/core/poll";
import { DEFAULT_PREFS, loadPrefs, normalizePrefs, PREFS_KEY, savePrefs } from "../mobile-space/client/src/core/prefs";
import { resampleTo16k } from "../mobile-space/client/src/core/handsfree";
import { asrLanguageFor, modelBytes } from "../mobile-space/client/src/core/moonshine";

const root = join(import.meta.dir, "..");
const app = readFileSync(join(root, "mobile-space/client/src/App.tsx"), "utf8");
const prompt = readFileSync(join(root, "mobile-space/server/src/prompt.ts"), "utf8");

type Ev = { type: string };
function feed(vad: AdaptiveVad, db: number, from: number, to: number, step = 50): Ev[] {
  const out: Ev[] = [];
  for (let t = from; t <= to; t += step) out.push(...vad.push(db, t));
  return out;
}

describe("VAD 自適應門檻", () => {
  test("三段靈敏度與最低門檻", () => {
    expect(SENSE_ABOVE_FLOOR_DB).toEqual({ high: 9, mid: 14, low: 20 });
    expect(MIN_VOICE_DB.high).toBeLessThan(MIN_VOICE_DB.mid);
    expect(MIN_VOICE_DB.mid).toBeLessThan(MIN_VOICE_DB.low);
    expect(VOICE_START_MS).toBe(150);
    expect(PAUSE_DEFAULT_SEC).toBe(1.2);
    expect(NO_SPEECH_PAUSE_MS).toBe(30000);
  });

  test("停頓秒數限制在 0.7～2.0", () => {
    expect(clampPauseSec(0.2)).toBe(0.7);
    expect(clampPauseSec(5)).toBe(2);
    expect(clampPauseSec("1.5")).toBe(1.5);
    expect(clampPauseSec("abc")).toBe(1.2);
  });

  test("rms 轉 dB", () => {
    expect(rmsToDb(1)).toBeCloseTo(0, 0);
    expect(rmsToDb(0.01)).toBeCloseTo(-40, 0);
  });

  test("短於 150 ms 的聲音不算開始說話", () => {
    const vad = new AdaptiveVad({ sensitivity: "mid" });
    feed(vad, -60, 0, 1000);
    const ev = feed(vad, -20, 1050, 1100);
    expect(ev.some((e) => e.type === "speech-start")).toBe(false);
  });

  test("持續 150 ms 以上開始說話，停頓 1.2 秒後結束並有倒數", () => {
    const vad = new AdaptiveVad({ sensitivity: "mid", pauseSec: 1.2 });
    feed(vad, -60, 0, 1000);
    const start = feed(vad, -20, 1050, 2000);
    expect(start.some((e) => e.type === "speech-start")).toBe(true);
    const mid = vad.snapshot(2300);
    expect(mid.spoke).toBe(true);
    expect(mid.countdownSec).not.toBeNull();
    expect(mid.countdownSec as number).toBeGreaterThan(0.5);
    const end = feed(vad, -60, 2050, 3400);
    const ended = end.find((e) => e.type === "speech-end") as { type: string; durationMs: number } | undefined;
    expect(ended).toBeTruthy();
    expect(ended!.durationMs).toBeGreaterThan(700);
  });

  test("低靈敏度不會被只高一點的聲音觸發，高靈敏度會", () => {
    const low = new AdaptiveVad({ sensitivity: "low" });
    feed(low, -60, 0, 1000);
    expect(feed(low, -48, 1050, 2000).some((e) => e.type === "speech-start")).toBe(false);
    const high = new AdaptiveVad({ sensitivity: "high" });
    feed(high, -60, 0, 1000);
    expect(feed(high, -48, 1050, 2000).some((e) => e.type === "speech-start")).toBe(true);
  });

  test("30 秒沒人說話會暫停", () => {
    const vad = new AdaptiveVad();
    const ev = feed(vad, -65, 0, 31000, 100);
    expect(ev.some((e) => e.type === "no-speech-timeout")).toBe(true);
    expect(vad.isPaused).toBe(true);
    vad.reset(32000);
    expect(vad.isPaused).toBe(false);
  });

  test("持續高噪會回報 noise", () => {
    const vad = new AdaptiveVad({ sensitivity: "mid" });
    feed(vad, -60, 0, 500);
    const ev = feed(vad, -15, 550, 500 + MAX_UTTERANCE_MS + 22000, 50);
    expect(ev.some((e) => e.type === "noise")).toBe(true);
  });
});

describe("語音快捷詞", () => {
  test("整句就是快捷詞才生效", () => {
    expect(parseVoiceCommand("看畫面").action).toBe("look");
    expect(parseVoiceCommand("看看這個！").action).toBe("look");
    expect(parseVoiceCommand("Look at screen.").action).toBe("look");
    expect(parseVoiceCommand("画面見て").action).toBe("look");
    expect(parseVoiceCommand("安靜").action).toBe("quiet");
    expect(parseVoiceCommand("停").action).toBe("quiet");
    expect(parseVoiceCommand("stop").action).toBe("quiet");
    expect(parseVoiceCommand("静かにして").action).toBe("quiet");
    expect(parseVoiceCommand("清除").action).toBe("clear");
    expect(parseVoiceCommand("重講").action).toBe("clear");
    expect(parseVoiceCommand("入力クリア").action).toBe("clear");
    expect(parseVoiceCommand("結束免手按").action).toBe("end-handsfree");
    expect(parseVoiceCommand("ループ終了").action).toBe("end-handsfree");
  });

  test("接在其他字後面不誤觸", () => {
    expect(parseVoiceCommand("這裡不安靜").action).toBeNull();
    expect(parseVoiceCommand("不要停下來").action).toBeNull();
    expect(parseVoiceCommand("please don't stop").action).toBeNull();
  });

  test("前面有停頓的句尾快捷詞生效並保留前面的話", () => {
    const r = parseVoiceCommand("這個角色怎麼打，看畫面");
    expect(r.action).toBe("look");
    expect(r.text).toBe("這個角色怎麼打");
  });

  test("一般句子不是快捷詞", () => {
    const r = parseVoiceCommand("今天天氣真好");
    expect(r.action).toBeNull();
    expect(r.text).toBe("今天天氣真好");
  });
});

describe("情緒前綴", () => {
  test("解析並剝除", () => {
    expect(parseMood("[mood:happy] 太棒了")).toEqual({ mood: "happy", text: "太棒了" });
    expect(parseMood("[mood:excited]耶")).toEqual({ mood: "excited", text: "耶" });
    expect(parseMood("【mood：thinking】嗯")).toEqual({ mood: "thinking", text: "嗯" });
    expect(parseMood("[mood:surprised] 哇")).toEqual({ mood: "surprised", text: "哇" });
    expect(parseMood("[mood:calm] 好")).toEqual({ mood: "calm", text: "好" });
  });

  test("沒有標記或未知標記不影響原文", () => {
    expect(parseMood("普通回覆")).toEqual({ mood: null, text: "普通回覆" });
    const unknown = parseMood("[mood:angry] 哼");
    expect(unknown.mood).toBeNull();
    expect(unknown.text).toBe("哼");
  });

  test("差分圖有就用，沒有就退回單圖", () => {
    expect(pickExpression("base", { happy: "happy-img" }, "happy")).toBe("happy-img");
    expect(pickExpression("base", {}, "happy")).toBe("base");
    expect(pickExpression(null, {}, null)).toBeNull();
    expect(normalizeExpressions({ happy: "data:image/png;base64,xx", calm: 3 }, (v) => typeof v === "string")).toEqual({ happy: "data:image/png;base64,xx" });
  });

  test("伺服器提示詞有情緒標記說明", () => {
    expect(prompt).toContain("[mood:happy]");
  });
});

describe("看圖等待與輪詢", () => {
  test("前 6 秒 450 ms，之後 1000 ms", () => {
    expect(pollDelayMs(0)).toBe(450);
    expect(pollDelayMs(5999)).toBe(450);
    expect(pollDelayMs(6000)).toBe(1000);
  });

  test("等待秒數一位小數", () => {
    expect(waitedSeconds(1000, 1000)).toBe("0.0");
    expect(waitedSeconds(0, 1234)).toBe("1.2");
  });

  test("過渡語依語言", () => {
    expect(lookFiller("zh-TW")).toBe("我看一下喔");
    expect(lookFiller("en")).toBe("Let me take a look.");
    expect(lookFiller("ja")).toBe("ちょっと見てみるね");
    expect(uiLanguage("auto", "ja-JP")).toBe("ja");
    expect(uiLanguage("auto", "en-US")).toBe("en");
  });
});

describe("路線 A 偏好", () => {
  test("預設極簡 HUD 與過渡語開啟", () => {
    expect(DEFAULT_PREFS.compactHud).toBe(true);
    expect(DEFAULT_PREFS.lookFiller).toBe(true);
    expect(DEFAULT_PREFS.pauseSec).toBe(1.2);
    expect(PREFS_KEY).not.toBe("");
  });

  test("壞資料回到預設，合法資料保留", () => {
    expect(normalizePrefs(null).compactHud).toBe(true);
    const p = normalizePrefs({ compactHud: false, sensitivity: "low", pauseSec: 9, lookFiller: false });
    expect(p.compactHud).toBe(false);
    expect(p.sensitivity).toBe("low");
    expect(p.pauseSec).toBe(2);
    expect(p.lookFiller).toBe(false);
  });

  test("儲存與讀取", () => {
    const mem = new Map<string, string>();
    const storage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
    expect(savePrefs(storage, { ...DEFAULT_PREFS, compactHud: false })).toBe(true);
    expect(loadPrefs(storage).compactHud).toBe(false);
    expect(loadPrefs({ getItem: () => "{bad" }).compactHud).toBe(true);
  });
});

describe("裝置端辨識", () => {
  test("語言對應模型", () => {
    expect(asrLanguageFor("zh-TW", "en").lang).toBe("zh");
    expect(asrLanguageFor("en", "zh").lang).toBe("en");
    expect(asrLanguageFor("ja", "zh").lang).toBe("ja");
    expect(asrLanguageFor("ko", "zh").lang).toBe("en");
    expect(modelBytes("zh")).toBeGreaterThan(10_000_000);
  });

  test("重新取樣到 16 kHz", () => {
    const input = new Float32Array(48000);
    for (let i = 0; i < input.length; i++) input[i] = Math.sin(i / 10);
    const out = resampleTo16k(input, 48000);
    expect(Math.abs(out.length - 16000)).toBeLessThanOrEqual(1);
    expect(resampleTo16k(input, 16000).length).toBe(48000);
  });
});

describe("App 接線", () => {
  test("極簡 HUD、抽屜、點按打斷、免手按與診斷都在", () => {
    expect(app).toContain("gb-hud");
    expect(app).toContain("moreTitle");
    expect(app).toContain("tapToStopSpeaking");
    expect(app).toContain("speechSynthesis");
    expect(app).toContain("diagHfBtn");
    expect(app).toContain("gb-preview-mini");
    expect(app).toContain("beginLookFeedback");
  });
});
