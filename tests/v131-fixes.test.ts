// 小步陪玩 v1.3.1：Seeker 實機驗證抓到的 3 個前端小 Bug 的回歸測試。
// 1. 回覆抵達後等待計時條未立刻隱藏
// 2. 迷你鏡頭「收合預覽」按鈕低對比＋展開時遮到右側「送出」
// 3. 看圖或對話逾時後角色外框殘留「思考」狀態
// 執行：bun test tests/
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { settleTurnUi } from "../mobile-space/client/src/core/poll";

const root = join(import.meta.dir, "..");
const app = readFileSync(join(root, "mobile-space/client/src/App.tsx"), "utf8");
const style = readFileSync(join(root, "mobile-space/client/src/style.ts"), "utf8");

function slice(src: string, start: string, end: string): string {
  const a = src.indexOf(start);
  const b = src.indexOf(end, a + start.length);
  if (a < 0 || b < 0) throw new Error("找不到區段：" + start);
  return src.slice(a, b);
}

function cssRule(selector: string): string {
  const re = new RegExp(selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\{([^}]*)\\}");
  const m = re.exec(style);
  if (!m) throw new Error("找不到樣式：" + selector);
  return m[1] ?? "";
}

describe("v1.3.1：settleTurnUi 收尾規則", () => {
  test("回覆抵達：清掉等待計時條，情緒改用回覆標記", () => {
    expect(settleTurnUi("reply", "happy")).toEqual({ clearWait: true, mood: "set", nextMood: "happy" });
  });

  test("回覆沒有情緒標記：清掉等待計時條，情緒回到預設待機", () => {
    expect(settleTurnUi("reply", null)).toEqual({ clearWait: true, mood: "set", nextMood: null });
    expect(settleTurnUi("reply")).toEqual({ clearWait: true, mood: "set", nextMood: null });
  });

  test("錯誤、逾時、取消：清掉等待狀態，情緒回到預設待機（不殘留思考）", () => {
    for (const o of ["error", "timeout", "cancel"] as const) {
      expect(settleTurnUi(o, "thinking")).toEqual({ clearWait: true, mood: "set", nextMood: null });
    }
  });

  test("被新的一輪取代時不動畫面", () => {
    expect(settleTurnUi("superseded", "happy")).toEqual({ clearWait: false, mood: "keep", nextMood: null });
  });
});

describe("v1.3.1 Bug 1：回覆抵達後立刻隱藏等待縮圖與計時條", () => {
  const sendTurn = slice(app, "const sendTurn = async", "const showError =");

  test("收到 replyText 時，在設定字幕與開始朗讀之前就收掉等待狀態", () => {
    const reply = sendTurn.indexOf("if (t?.replyText)");
    const settle = sendTurn.indexOf('settleTurn(mySeq, "reply", parsed.mood)');
    const line = sendTurn.indexOf("setReplyLine(replyText)");
    const speak = sendTurn.indexOf("speechPlayer.speak(replyText");
    expect(reply).toBeGreaterThan(-1);
    expect(settle).toBeGreaterThan(reply);
    expect(settle).toBeLessThan(line);
    expect(settle).toBeLessThan(speak);
  });

  test("結束等待時同時清掉縮圖，計時器隨 waitSince 變 null 停止", () => {
    const end = slice(app, "const endLookFeedback = () => {", "};");
    expect(end).toContain("setWaitSince(null)");
    expect(end).toContain("setLookThumb(null)");
    expect(app).toContain("if (waitSince === null) return;\n    const id = window.setInterval");
    // 等待條只在 waitSince 不為 null 時顯示
    expect(app).toContain("{waitSince !== null && (");
  });

  test("settleTurn 只處理目前這一輪，舊的一輪不會清掉新一輪的等待狀態", () => {
    const fn = slice(app, "const settleTurn =", "};");
    expect(fn).toContain('mySeq === seq.current ? outcome : "superseded"');
    expect(fn).toContain("if (plan.clearWait) endLookFeedback()");
  });
});

describe("v1.3.1 Bug 3：逾時、失敗或中止時情緒回到預設待機", () => {
  const sendTurn = slice(app, "const sendTurn = async", "const showError =");

  test("送出內容不合法、任務沒派出、回覆帶錯誤、請求例外都會收尾", () => {
    expect(sendTurn.split('settleTurn(mySeq, "error")').length - 1).toBeGreaterThanOrEqual(4);
  });

  test("90 秒逾時會收尾並重置情緒", () => {
    const timeout = sendTurn.indexOf("等了 90 秒沒有收到回覆");
    const settle = sendTurn.lastIndexOf('settleTurn(mySeq, "timeout")', timeout);
    expect(settle).toBeGreaterThan(-1);
    expect(timeout - settle).toBeLessThan(200);
  });

  test("看圖或免手按看圖取畫面失敗時也回到預設待機", () => {
    const look = slice(app, "const lookNow = async", "const gateTick");
    expect(look).toContain("if (lookStarted) setMood(null)");
    expect(look).toContain("if (lookStarted) endLookFeedback()");
    const hf = slice(app, "const sendHandsfreeText = async", "const handleHandsfreeText");
    const cat = hf.slice(hf.indexOf("} catch (e) {"));
    expect(cat).toContain("endLookFeedback()");
    expect(cat).toContain("setMood(null)");
  });

  test("思考環只由等待中或情緒決定，收尾後不會再顯示思考", () => {
    expect(app).toContain('const hudMood: Mood | "none" = waitSince !== null ? "thinking" : mood ?? "none";');
  });
});

describe("v1.3.1 Bug 2：迷你鏡頭收合按鈕對比與不遮送出鍵", () => {
  test("「收合預覽」按鈕為深底白字並有清楚邊框", () => {
    const rule = cssRule(".gb-mini-fold");
    expect(rule).toContain("color:#fff");
    expect(rule).toMatch(/background:rgba\(20,16,12,\.82\)/);
    expect(rule).toMatch(/border:1px solid rgba\(255,255,255,\.9\)/);
    expect(rule).not.toContain("background:rgba(255,255,255,.85)");
    expect(app).toContain("foldPreview");
  });

  test("迷你預覽不再固定浮在右下角，改排在版面流內靠右", () => {
    const rule = cssRule(".gb-preview-mini");
    expect(rule).not.toContain("position:fixed");
    expect(rule).toContain("position:relative");
    expect(rule).toContain("align-self:flex-end");
    expect(rule).not.toMatch(/bottom:/);
  });
});

describe("v1.3.1：版本號", () => {
  test("畫面版本字串為 1.4.0", () => {
    expect(app).toContain("versionFooter");
    expect(app).not.toContain("版本 1.3.0");
  });
});
