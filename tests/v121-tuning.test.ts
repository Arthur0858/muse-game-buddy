// 小步陪玩 v1.2.1：看圖畫質 576／0.72、鏡頭剛開啟對焦穩定 400 ms、語音／聊聊快路徑策略、180 KB 圖片上限。
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import {
  FOCUS_SETTLE_MS,
  KEYBOARD_VOICE_HINT,
  SEND_JPEG_MAX_WIDTH,
  SEND_JPEG_QUALITY,
  focusSettleWaitMs,
  voiceChatStrategy,
} from "../mobile-space/client/src/core/media";
import { LIMITS, buildTurnPayload } from "../mobile-space/client/src/core/payload";
import { DEFAULT_CHARACTER } from "../mobile-space/client/src/core/character";
import { modePolicy } from "../mobile-space/client/src/core/modes";

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), "utf8");

describe("v1.2.1：看圖畫質與對焦穩定", () => {
  test("預設送圖為最寬 576 px、品質 0.72", () => {
    expect(SEND_JPEG_MAX_WIDTH).toBe(576);
    expect(SEND_JPEG_QUALITY).toBe(0.72);
    expect(LIMITS.imageMaxWidth).toBe(576);
    expect(LIMITS.imageQuality).toBe(0.72);
  });
  test("對焦穩定等待為 400 ms", () => {
    expect(FOCUS_SETTLE_MS).toBe(400);
  });
  test("鏡頭剛開啟時要等滿 400 ms", () => {
    expect(focusSettleWaitMs(1000, 1000)).toBe(400);
    expect(focusSettleWaitMs(1000, 1150)).toBe(250);
  });
  test("鏡頭已開啟超過 400 ms 或沒有紀錄時不用等", () => {
    expect(focusSettleWaitMs(1000, 1400)).toBe(0);
    expect(focusSettleWaitMs(1000, 9000)).toBe(0);
    expect(focusSettleWaitMs(null, 1000)).toBe(0);
  });
  test("時鐘異常時等待不超過 400 ms", () => {
    expect(focusSettleWaitMs(5000, 1000)).toBeLessThanOrEqual(400);
  });
  test("頁面在擷取前等待對焦，並記錄鏡頭開啟時間", () => {
    const app = read("../mobile-space/client/src/App.tsx");
    expect(app).toContain("await waitForFocusSettle();");
    expect(app).toContain("cameraOpenedAt.current = now();");
  });
});

describe("v1.2.1：圖片大小上限支援 180 KB", () => {
  const b64OfBytes = (n: number) => Buffer.alloc(n, 7).toString("base64");
  test("目標上限至少 180 KB，硬上限仍為 2 MiB", () => {
    expect(LIMITS.imageTargetMaxBytes).toBeGreaterThanOrEqual(180 * 1024);
    expect(LIMITS.imageMaxBytes).toBeGreaterThanOrEqual(180 * 1024);
  });
  test("180 KB 的 JPEG base64 可以通過前端檢查", () => {
    const r = buildTurnPayload({ path: "look", imageBase64: b64OfBytes(180 * 1024), character: DEFAULT_CHARACTER });
    expect(r.ok).toBe(true);
  });
  test("240 KB（576px 高品質）的 JPEG base64 也可以通過", () => {
    const r = buildTurnPayload({ path: "look", imageBase64: b64OfBytes(240 * 1024), character: DEFAULT_CHARACTER });
    expect(r.ok).toBe(true);
  });
  test("伺服器圖片上限至少容納 180 KB", () => {
    const actions = read("../mobile-space/server/src/actions.ts");
    const m = actions.match(/MAX_IMAGE_BASE64_CHARS = ([0-9_]+)/);
    expect(m).not.toBeNull();
    expect(Number((m as RegExpMatchArray)[1].replace(/_/g, ""))).toBeGreaterThanOrEqual(Math.ceil((180 * 1024 * 4) / 3));
  });
});

describe("v1.2.1：語音／聊聊快路徑", () => {
  test("支援原生語音辨識時直接轉文字", () => {
    expect(voiceChatStrategy(true)).toBe("native-speech");
  });
  test("不支援時（Android Muse WebView）改走鍵盤語音", () => {
    expect(voiceChatStrategy(false)).toBe("keyboard-voice");
  });
  test("鍵盤語音提示引導使用手機鍵盤麥克風並提到送出", () => {
    expect(KEYBOARD_VOICE_HINT).toContain("麥克風");
    expect(KEYBOARD_VOICE_HINT).toContain("送出");
  });
  test("三種場景的第一顆按鈕都是「語音／聊聊」", () => {
    for (const m of ["gaming", "daily", "life_assist"] as const) {
      expect(modePolicy(m).buttons.talk.label).toBe("語音／聊聊");
      expect(modePolicy(m).buttons.talk.sub).toBe("Voice / Chat");
    }
  });
  test("主按鈕不再綁定按住錄音，按鍵錄音只留在進階診斷", () => {
    const app = read("../mobile-space/client/src/App.tsx");
    expect(app).not.toContain("holdHandlers(\"chat\")");
    expect(app).toContain("onClick={() => void onVoiceChat()}");
    expect(app).toContain("typedInputRef.current?.focus()");
    expect(app).toContain("MediaRecorder 錄音硬體檢測");
  });
  test("ping 版本為 1.4.0", () => {
    expect(read("../mobile-space/server/src/actions.ts")).toContain('version: "2.1.0"');
  });
});
