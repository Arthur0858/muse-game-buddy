// 灰階差異與防打擾閘門單元測試。執行：bun test tests/
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import {
  DEFAULT_GATE_RULES as R,
  decideGate,
  downscaleGray,
  grayDiff,
  initialGateState,
  rgbaToGray,
  rulesFromJson,
  type GateDecision,
  type GateState,
} from "../mobile-space/client/src/core/gate";

const N = R.thumbWidth * R.thumbHeight;
const flat = (v: number) => new Float64Array(N).fill(v);
// 棋盤格，讓「不同畫面」差異明顯
const checker = (a: number, b: number, cell = 4) => {
  const f = new Float64Array(N);
  for (let y = 0; y < R.thumbHeight; y++)
    for (let x = 0; x < R.thumbWidth; x++)
      f[y * R.thumbWidth + x] = (Math.floor(x / cell) + Math.floor(y / cell)) % 2 ? a : b;
  return f;
};

type Step = { frame: Float64Array | null; forced?: boolean; dt?: number };
function run(steps: Step[], start = 100_000): GateDecision[] {
  let s: GateState = initialGateState();
  let t = start;
  const out: GateDecision[] = [];
  for (const st of steps) {
    t += st.dt ?? R.intervalMs;
    const d = decideGate(s, st.frame, t, R, st.forced ?? false);
    s = d.state;
    out.push(d);
  }
  return out;
}
const sent = (ds: GateDecision[]) => ds.filter((d) => d.send).length;

describe("規則檔", () => {
  test("gate-rules.json 與模組預設值一致", () => {
    const json = JSON.parse(readFileSync(new URL("../shared/gate-rules.json", import.meta.url), "utf8"));
    expect(rulesFromJson(json)).toEqual(R);
    expect(json.sampling.intervalMs).toBe(1500);
  });
});

describe("灰階與差異", () => {
  test("RGBA 轉灰階：白=255、黑=0、純綠≈149.7", () => {
    const g = rgbaToGray([255, 255, 255, 255, 0, 0, 0, 255, 0, 255, 0, 255]);
    expect(g[0]).toBeCloseTo(255, 5);
    expect(g[1]).toBeCloseTo(0, 5);
    expect(g[2]).toBeCloseTo(0.587 * 255, 3);
  });
  test("相同畫面差異 0；全黑對全白差異 1", () => {
    expect(grayDiff(flat(80), flat(80))).toEqual({ ok: true, diff: 0 });
    expect(grayDiff(flat(0), flat(255))).toEqual({ ok: true, diff: 1 });
  });
  test("縮小：128×72 平均縮成 64×36，長度正確", () => {
    const src = new Float64Array(128 * 72).fill(100);
    const small = downscaleGray(src, 128, 72, 64, 36);
    expect(small.length).toBe(N);
    expect(small[0]).toBeCloseTo(100, 6);
  });
  test("縮小：來源比目標小也能取樣", () => {
    const small = downscaleGray(new Float64Array(8 * 4).fill(50), 8, 4, 64, 36);
    expect(small.length).toBe(N);
    expect(small[N - 1]).toBeCloseTo(50, 6);
  });
});

describe("閘門：激戰靜音", () => {
  test("畫面持續劇烈變動時完全不送", () => {
    const steps: Step[] = [{ frame: flat(0) }];
    for (let i = 0; i < 20; i++) steps.push({ frame: i % 2 ? flat(0) : flat(255) });
    const ds = run(steps);
    expect(sent(ds)).toBe(0);
    expect(ds.slice(1).every((d) => d.scene === "combat" && d.reason === "intense-combat")).toBe(true);
  });
  test("激戰中途短暫停一下再繼續打，也不送", () => {
    const steps: Step[] = [{ frame: flat(0) }, { frame: flat(255) }, { frame: flat(0) }, { frame: flat(0) }, { frame: flat(255) }, { frame: flat(0) }];
    expect(sent(run(steps))).toBe(0);
  });
});

describe("閘門：停頓與切換觸發", () => {
  test("畫面停頓連續 3 次後送一次，同一段停頓不重送", () => {
    const ds = run([{ frame: flat(100) }, { frame: flat(101) }, { frame: flat(100) }, { frame: flat(101) }, { frame: flat(100) }, { frame: flat(100) }]);
    expect(ds[3]!.send).toBe(true);
    expect(ds[3]!.reason).toBe("pause");
    expect(sent(ds)).toBe(1);
    expect(ds[5]!.reason).toBe("pause-already-sent");
  });
  test("停頓次數還沒到不送", () => {
    const ds = run([{ frame: flat(100) }, { frame: flat(100) }, { frame: flat(100) }]);
    expect(sent(ds)).toBe(0);
  });
  test("場景切換後畫面穩定 2 次才送", () => {
    const a = checker(20, 60);
    const b = checker(60, 100);
    const ds = run([{ frame: a }, { frame: b }, { frame: b }, { frame: b }]);
    expect(ds[1]!.reason).toBe("scene-change");
    expect(ds[1]!.send).toBe(false);
    expect(ds[2]!.reason).toBe("settling");
    expect(ds[3]!.send).toBe(true);
    expect(ds[3]!.reason).toBe("change");
  });
});

describe("閘門：冷卻期抑制", () => {
  test("冷卻期內的第二次停頓事件被抑制", () => {
    // 第一次停頓送出後，畫面中等變動一陣子，再停頓；時間仍在 20 秒冷卻內
    const steps: Step[] = [
      { frame: flat(100) }, { frame: flat(100) }, { frame: flat(100) }, { frame: flat(100) }, // 第 4 張送出
      { frame: flat(120) }, { frame: flat(140) }, // 中等變動，重置停頓
      { frame: flat(160) }, { frame: flat(160) }, { frame: flat(160) }, { frame: flat(160) }, // 新停頓
    ];
    const ds = run(steps);
    expect(ds[3]!.send).toBe(true);
    expect(sent(ds)).toBe(1);
    expect(ds.some((d) => d.reason === "cooldown" || d.reason === "duplicate")).toBe(true);
  });
  test("冷卻期過後，不同畫面的新停頓可以再送", () => {
    const steps: Step[] = [
      { frame: flat(100) }, { frame: flat(100) }, { frame: flat(100) }, { frame: flat(100) },
    ];
    const ds1 = run(steps);
    expect(ds1[3]!.send).toBe(true);
    let s = ds1[3]!.state;
    let t = 100_000 + 4 * R.intervalMs + R.cooldownMs + 1000;
    const seq = [flat(120), flat(140), flat(180), flat(180), flat(180), flat(180)];
    const out: GateDecision[] = [];
    for (const f of seq) {
      t += R.intervalMs;
      const d = decideGate(s, f, t, R, false);
      s = d.state;
      out.push(d);
    }
    expect(sent(out)).toBe(1);
  });
  test("同一畫面去重：冷卻過了但畫面和上次送的一樣，不重送", () => {
    const ds1 = run([{ frame: flat(100) }, { frame: flat(100) }, { frame: flat(100) }, { frame: flat(100) }]);
    let s = ds1[3]!.state;
    // 模擬離開停頓再回到同一畫面，且時間已過冷卻
    let t = 100_000 + R.cooldownMs + 60_000;
    const out: GateDecision[] = [];
    for (const f of [flat(120), flat(140), flat(100), flat(100), flat(100), flat(100)]) {
      t += R.intervalMs;
      const d = decideGate(s, f, t, R, false);
      s = d.state;
      out.push(d);
    }
    expect(sent(out)).toBe(0);
    expect(out.some((d) => d.reason === "duplicate")).toBe(true);
  });
});

describe("閘門：主動提問強制通過", () => {
  test("激戰中主動提問仍送出", () => {
    const ds = run([{ frame: flat(0) }, { frame: flat(255) }, { frame: flat(0), forced: true }]);
    expect(ds[2]!.send).toBe(true);
    expect(ds[2]!.reason).toBe("user-ask");
  });
  test("冷卻期內主動提問仍送出", () => {
    const ds = run([
      { frame: flat(100) }, { frame: flat(100) }, { frame: flat(100) }, { frame: flat(100) },
      { frame: flat(100), forced: true },
    ]);
    expect(ds[3]!.send).toBe(true);
    expect(ds[4]!.send).toBe(true);
    expect(ds[4]!.reason).toBe("user-ask");
  });
  test("第一張就主動提問也送出", () => {
    const ds = run([{ frame: flat(50), forced: true }]);
    expect(ds[0]!.send).toBe(true);
  });
});

describe("閘門：異常邊界值", () => {
  test("空陣列、null、undefined 不送也不丟例外", () => {
    for (const bad of [new Float64Array(0), null, undefined]) {
      const d = decideGate(initialGateState(), bad as never, 0, R, true);
      expect(d.send).toBe(false);
      expect(d.reason).toBe("invalid-frame");
    }
  });
  test("含 NaN 或 Infinity 視為異常", () => {
    const nan = flat(10); nan[5] = NaN;
    const inf = flat(10); inf[7] = Infinity;
    expect(grayDiff(flat(10), nan).ok).toBe(false);
    expect(decideGate(initialGateState(), inf, 0).reason).toBe("invalid-frame");
  });
  test("長度不同的兩張差異回傳錯誤", () => {
    expect(grayDiff(flat(10), new Float64Array(10)).ok).toBe(false);
  });
  test("超出 0～255 的值會夾住，差異仍在 0～1", () => {
    const r = grayDiff(flat(-500), flat(9999));
    expect(r.ok && r.diff).toBe(1);
  });
  test("異常影格不會破壞既有狀態", () => {
    const s1 = decideGate(initialGateState(), flat(100), 1000).state;
    const bad = decideGate(s1, null, 2500);
    expect(bad.state).toBe(s1);
    const next = decideGate(bad.state, flat(100), 4000);
    expect(next.reason).not.toBe("first-frame");
  });
  test("時間不是數字時不丟例外", () => {
    const d = decideGate(initialGateState(), flat(1), NaN, R, true);
    expect(d.send).toBe(true);
  });
  test("縮小的異常尺寸回傳空陣列", () => {
    expect(downscaleGray(flat(1), 0, 0, 64, 36).length).toBe(0);
  });
});

// ---------------- 正式 MVP v1.0.0 追加 ----------------

/** 讓畫面停頓一次：第一張、之後連續靜止，回傳最後狀態與是否送出 */
function pauseOnce(s: GateState, t: number, frame: Float64Array): { state: GateState; sent: boolean; t: number; reasons: string[] } {
  let sent = false;
  const reasons: string[] = [];
  // 先用一張中等變動的畫面離開上一段停頓
  for (const f of [checker(30, 90), frame, frame, frame, frame]) {
    t += R.intervalMs;
    const d = decideGate(s, f, t, R, false);
    s = d.state;
    reasons.push(d.reason);
    if (d.send) sent = true;
  }
  return { state: s, sent, t, reasons };
}

describe("v1.0.0：冷卻 25 秒、每分鐘最多 2 次", () => {
  test("預設冷卻為 25 秒、每分鐘上限為 2 次", () => {
    expect(R.cooldownMs).toBe(25000);
    expect(R.maxAutoSendsPerMinute).toBe(2);
  });
  test("送圖規格為最寬 576、品質 0.72（v1.2.1）", () => {
    const json = JSON.parse(readFileSync(new URL("../shared/gate-rules.json", import.meta.url), "utf8"));
    expect(json.send.jpegMaxWidth).toBe(576);
    expect(json.send.jpegQuality).toBe(0.72);
    expect(json.paths.chat.withImage).toBe(false);
    expect(json.paths.look.withImage).toBe(true);
  });
  test("第一次自動送出後 20～25 秒內的新停頓仍被冷卻抑制", () => {
    const first = pauseOnce(initialGateState(), 100_000, flat(100));
    expect(first.sent).toBe(true);
    const later = pauseOnce(first.state, first.t + 14000, flat(170));
    expect(later.sent).toBe(false);
    expect(later.reasons).toContain("cooldown");
  });
  test("超過 25 秒後，不同畫面的新停頓可以再送", () => {
    const first = pauseOnce(initialGateState(), 100_000, flat(100));
    expect(first.sent).toBe(true);
    const later = pauseOnce(first.state, first.t + 26000, flat(170));
    expect(later.sent).toBe(true);
  });
  test("一分鐘內第 3 次自動插話被上限抑制", () => {
    // 冷卻設為 0，只看每分鐘上限
    const rules = { ...R, cooldownMs: 0 };
    let s = initialGateState();
    let t = 500_000;
    const results: boolean[] = [];
    const reasons: string[] = [];
    for (const v of [100, 150, 200]) {
      for (const f of [checker(30, 90), flat(v), flat(v), flat(v), flat(v)]) {
        t += 1500;
        const d = decideGate(s, f, t, rules, false);
        s = d.state;
        if (d.send) results.push(true);
        reasons.push(d.reason);
      }
    }
    expect(results.length).toBe(2);
    expect(reasons).toContain("rate-limit");
  });
  test("主動看畫面不受 25 秒冷卻與每分鐘上限限制", () => {
    const first = pauseOnce(initialGateState(), 100_000, flat(100));
    const d = decideGate(first.state, flat(100), first.t + 1000, R, true);
    expect(d.send).toBe(true);
    expect(d.reason).toBe("user-ask");
  });
});
