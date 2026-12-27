// 小步陪玩 v1.3.0 路線 A：Seeker 一鍵免手按診斷。
// 逐項檢查 WebAssembly、Worker、AudioWorklet、getUserMedia(audio)、AnalyserNode、辨識引擎與模型來源可達性，
// 並視情況實際載入裝置端辨識，回報端對端狀態。每一項都有逾時，不會卡住。

import { MODEL_PROBE_URL, ORT_MODULE_URL, asrLanguageFor, createMoonshine, modelBytes } from "./moonshine";

export type ProbeStatus = "PASS" | "WARN" | "FAIL";
export type ProbeLine = { name: string; status: ProbeStatus; detail: string; ms: number | null };

function withTimeout<T>(p: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(label + "逾時（" + ms + " ms）")), ms);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      },
    );
  });
}

async function timed(name: string, fn: () => Promise<{ status: ProbeStatus; detail: string }>): Promise<ProbeLine> {
  const t0 = performance.now();
  try {
    const r = await fn();
    return { name, status: r.status, detail: r.detail, ms: Math.round(performance.now() - t0) };
  } catch (e) {
    return { name, status: "FAIL", detail: e instanceof Error ? e.message : String(e), ms: Math.round(performance.now() - t0) };
  }
}

async function probeUrl(url: string): Promise<{ status: ProbeStatus; detail: string }> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch(url, { method: "GET", headers: { Range: "bytes=0-0" }, signal: ctrl.signal });
    const cors = res.headers.get("access-control-allow-origin");
    if (!res.ok && res.status !== 206) return { status: "FAIL", detail: "HTTP " + res.status };
    return { status: "PASS", detail: "HTTP " + res.status + (cors ? "，CORS " + cors : "，可讀取") };
  } finally {
    clearTimeout(t);
  }
}

export async function runHandsfreeDiagnostics(opts: { languageMode?: string | null; loadModel?: boolean } = {}): Promise<ProbeLine[]> {
  const lines: ProbeLine[] = [];
  lines.push(
    await timed("1. WebAssembly", async () => {
      if (typeof WebAssembly === "undefined") return { status: "FAIL", detail: "沒有 WebAssembly" };
      const mod = await WebAssembly.compile(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0]));
      return { status: mod ? "PASS" : "FAIL", detail: "可以編譯最小模組" };
    }),
  );
  lines.push(
    await timed("2. Worker（Blob）", async () => {
      if (typeof Worker === "undefined") return { status: "FAIL", detail: "沒有 Worker" };
      const url = URL.createObjectURL(new Blob(["self.onmessage=()=>self.postMessage('ok')"], { type: "text/javascript" }));
      try {
        const w = new Worker(url);
        const ok = await withTimeout(new Promise<boolean>((resolve) => {
          w.onmessage = () => resolve(true);
          w.onerror = () => resolve(false);
          w.postMessage("ping");
        }), 4000, "Worker ");
        w.terminate();
        return { status: ok ? "PASS" : "WARN", detail: ok ? "Blob Worker 可以啟動並回應" : "Blob Worker 啟動失敗（本版辨識在主執行緒執行，不影響）" };
      } finally {
        URL.revokeObjectURL(url);
      }
    }),
  );
  lines.push(
    await timed("3. AudioWorklet", async () => {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return { status: "FAIL", detail: "沒有 AudioContext" };
      const ac = new AC();
      try {
        const ok = typeof ac.audioWorklet?.addModule === "function";
        return { status: ok ? "PASS" : "WARN", detail: ok ? "支援 AudioWorklet，取樣率 " + ac.sampleRate : "沒有 AudioWorklet，會改用 ScriptProcessor" };
      } finally {
        void ac.close().catch(() => undefined);
      }
    }),
  );
  lines.push(
    await timed("4. getUserMedia(audio)", async () => {
      if (!navigator.mediaDevices?.getUserMedia) return { status: "FAIL", detail: "沒有 getUserMedia" };
      const s = await withTimeout(navigator.mediaDevices.getUserMedia({ audio: true }), 10000, "麥克風 ");
      const track = s.getAudioTracks()[0];
      const label = track?.label || "麥克風";
      const settings = track?.getSettings?.();
      s.getTracks().forEach((t) => t.stop());
      return { status: track ? "PASS" : "FAIL", detail: label + (settings?.sampleRate ? "，" + settings.sampleRate + " Hz" : "") };
    }),
  );
  lines.push(
    await timed("5. AnalyserNode", async () => {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return { status: "FAIL", detail: "沒有 AudioContext" };
      const ac = new AC();
      try {
        const a = ac.createAnalyser();
        const buf = new Float32Array(a.fftSize);
        a.getFloatTimeDomainData(buf);
        return { status: "PASS", detail: "可以讀取時域樣本，fftSize " + a.fftSize };
      } finally {
        void ac.close().catch(() => undefined);
      }
    }),
  );
  lines.push(await timed("6. 辨識引擎來源（jsDelivr onnxruntime-web）", () => probeUrl(ORT_MODULE_URL)));
  lines.push(await timed("7. 模型來源（Hugging Face Moonshine）", () => probeUrl(MODEL_PROBE_URL)));

  const engineOk = lines[0]?.status === "PASS" && lines[5]?.status === "PASS" && lines[6]?.status === "PASS";
  if (opts.loadModel !== false && engineOk) {
    const { lang, note } = asrLanguageFor(opts.languageMode, typeof navigator !== "undefined" ? navigator.language : null);
    lines.push(
      await timed("8. 端對端：載入模型並辨識 1 秒靜音", async () => {
        let last = 0;
        const rec = await withTimeout(createMoonshine(lang, (f) => (last = f), 120000), 180000, "載入模型 ");
        const text = await withTimeout(rec.transcribe(new Float32Array(16000)), 30000, "辨識 ");
        return {
          status: "PASS",
          detail: "模型 " + lang + "（約 " + (modelBytes(lang) / 1048576).toFixed(1) + " MB，進度 " + Math.round(last * 100) + "%）可載入並執行；靜音辨識結果「" + text + "」" + (note ? "；" + note : ""),
        };
      }),
    );
  } else {
    lines.push({ name: "8. 端對端", status: "WARN", detail: "前面的必要項目未通過，略過載入模型；免手按會降級為鍵盤麥克風或打字", ms: null });
  }
  return lines;
}

export function formatDiagnostics(lines: ProbeLine[]): string {
  return lines.map((l) => l.name + "：" + l.status + "｜" + l.detail + (l.ms !== null ? "｜" + l.ms + " ms" : "")).join("\n");
}
