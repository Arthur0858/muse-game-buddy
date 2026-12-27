// 小步陪玩 v1.3.0 路線 A：免手按聆聽。
//
// 麥克風 → AudioContext → 每約 50～64 ms 一段樣本 → 算音量（dB）交給 AdaptiveVad 判斷一句話的開始與結束，
// 同時把樣本收集起來，在背景非同步轉成 16 kHz，一句話結束時交給裝置端辨識（Moonshine）轉成文字。
// 播報期間由呼叫端呼叫 setMuted(true) 丟掉聲音；任何啟動失敗都回報原因，不丟出未捕捉的例外。

import { AdaptiveVad, rmsToDb, type Sensitivity, type VadEvent } from "./vad";
import { asrLanguageFor, createMoonshine, type StreamingRecognizer } from "./moonshine";

export type HandsfreeEngine = "moonshine" | "native";

export type HandsfreeCallbacks = {
  onLevel?: (level: number, db: number) => void;
  onSpeechStart?: () => void;
  onCountdown?: (sec: number | null) => void;
  onUtterance?: (text: string) => void;
  onPartial?: (text: string) => void;
  onNoSpeech?: () => void;
  onNoise?: () => void;
  onError?: (message: string) => void;
  onProgress?: (fraction: number) => void;
};

export type HandsfreeOptions = {
  sensitivity: Sensitivity;
  pauseSec: number;
  languageMode: string | null | undefined;
  browserLang: string | null | undefined;
  /** 系統語音辨識可用且不是 Android WebView 時，優先用系統辨識 */
  preferNative: boolean;
  recognitionLang: string;
};

export type HandsfreeSession = {
  engine: HandsfreeEngine;
  setMuted(muted: boolean): void;
  resume(): void;
  setSensitivity(s: Sensitivity): void;
  setPauseSec(sec: number): void;
  stop(): void;
};

export function resampleTo16k(input: Float32Array, fromRate: number): Float32Array {
  if (!input.length) return new Float32Array(0);
  if (fromRate === 16000) return input.slice();
  const ratio = fromRate / 16000;
  const outLen = Math.max(1, Math.floor(input.length / ratio));
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const pos = i * ratio;
    const i0 = Math.floor(pos);
    const i1 = Math.min(input.length - 1, i0 + 1);
    const frac = pos - i0;
    out[i] = (input[i0] ?? 0) * (1 - frac) + (input[i1] ?? 0) * frac;
  }
  return out;
}

function rms(buf: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < buf.length; i++) sum += (buf[i] as number) * (buf[i] as number);
  return Math.sqrt(sum / Math.max(1, buf.length));
}

const nowMs = () => (typeof performance !== "undefined" ? performance.now() : Date.now());

type NativeRecognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort?(): void;
};

function nativeCtor(): (new () => NativeRecognition) | null {
  const w = window as unknown as { SpeechRecognition?: new () => NativeRecognition; webkitSpeechRecognition?: new () => NativeRecognition };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

let cachedRecognizer: { lang: string; rec: StreamingRecognizer } | null = null;

async function openMicStream(): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error("這個畫面不能使用麥克風");
  return navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
}

export async function startHandsfree(opts: HandsfreeOptions, cb: HandsfreeCallbacks): Promise<HandsfreeSession> {
  const stream = await openMicStream();
  const vad = new AdaptiveVad({ sensitivity: opts.sensitivity, pauseSec: opts.pauseSec });
  let muted = false;
  let stopped = false;
  const stopTracks = () => stream.getTracks().forEach((t) => t.stop());

  const Native = opts.preferNative ? nativeCtor() : null;
  if (Native) {
    // 系統語音辨識：自己判斷一句話結束，搭配音量錶顯示。
    let rec: NativeRecognition | null = null;
    let ac: AudioContext | null = null;
    let meterTimer = 0;
    try {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AC) {
        ac = new AC();
        const analyser = ac.createAnalyser();
        analyser.fftSize = 1024;
        ac.createMediaStreamSource(stream).connect(analyser);
        const buf = new Float32Array(analyser.fftSize);
        meterTimer = window.setInterval(() => {
          analyser.getFloatTimeDomainData(buf);
          const db = rmsToDb(rms(buf));
          cb.onLevel?.(Math.min(1, rms(buf) * 4), db);
          for (const ev of vad.push(db, nowMs())) handleVadOnly(ev);
        }, 60);
      }
      const handleVadOnly = (ev: VadEvent) => {
        if (ev.type === "no-speech-timeout") cb.onNoSpeech?.();
      };
      const startRec = () => {
        if (stopped) return;
        rec = new Native();
        rec.lang = opts.recognitionLang;
        rec.continuous = true;
        rec.interimResults = true;
        rec.onresult = (e) => {
          if (muted) return;
          let finalText = "";
          let interim = "";
          for (let i = e.resultIndex; i < e.results.length; i++) {
            const r = e.results[i];
            const t = r?.[0]?.transcript ?? "";
            if (r?.isFinal) finalText += t;
            else interim += t;
          }
          if (interim) cb.onPartial?.(interim);
          if (finalText.trim()) cb.onUtterance?.(finalText.trim());
        };
        rec.onerror = (e) => {
          if (e.error === "not-allowed" || e.error === "service-not-allowed") cb.onError?.("麥克風或語音辨識被拒絕");
        };
        rec.onend = () => {
          if (!stopped && !muted) {
            try {
              rec?.start();
            } catch {
              // 已在執行
            }
          }
        };
        rec.start();
      };
      vad.reset(nowMs());
      startRec();
      return {
        engine: "native",
        setMuted(m) {
          muted = m;
          if (m) {
            try {
              rec?.stop();
            } catch {}
          } else if (!stopped) {
            try {
              rec?.start();
            } catch {}
          }
        },
        resume() {
          vad.reset(nowMs());
        },
        setSensitivity(s) {
          vad.setSensitivity(s);
        },
        setPauseSec(sec) {
          vad.setPauseSec(sec);
        },
        stop() {
          stopped = true;
          window.clearInterval(meterTimer);
          try {
            rec?.abort?.();
            rec?.stop();
          } catch {}
          void ac?.close().catch(() => undefined);
          stopTracks();
        },
      };
    } catch (e) {
      window.clearInterval(meterTimer);
      void ac?.close().catch(() => undefined);
      stopTracks();
      throw e;
    }
  }

  // 裝置端 Moonshine
  const { lang } = asrLanguageFor(opts.languageMode, opts.browserLang);
  let recognizer: StreamingRecognizer;
  try {
    if (cachedRecognizer && cachedRecognizer.lang === lang) recognizer = cachedRecognizer.rec;
    else {
      recognizer = await createMoonshine(lang, (f) => cb.onProgress?.(f));
      cachedRecognizer = { lang, rec: recognizer };
    }
  } catch (e) {
    stopTracks();
    throw e;
  }
  if (stopped) {
    stopTracks();
    throw new Error("已取消");
  }

  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) {
    stopTracks();
    throw new Error("這個畫面沒有 AudioContext");
  }
  const ac = new AC();
  if (ac.state === "suspended") await ac.resume().catch(() => undefined);
  const source = ac.createMediaStreamSource(stream);
  const rate = ac.sampleRate;

  let collecting = false;
  let chunks: Float32Array[] = [];
  let lead: Float32Array[] = [];
  let transcribing = false;
  let dropUtterance = false;
  const queue: Float32Array[] = [];

  const finishUtterance = () => {
    const total = chunks.reduce((s, c) => s + c.length, 0);
    const all = new Float32Array(total);
    let at = 0;
    for (const c of chunks) {
      all.set(c, at);
      at += c.length;
    }
    chunks = [];
    collecting = false;
    if (dropUtterance) {
      // 持續高噪：這一段比較像背景噪音，不送出
      dropUtterance = false;
      return;
    }
    if (total < rate * 0.25) return;
    queue.push(resampleTo16k(all, rate));
    void drain();
  };

  const drain = async () => {
    if (transcribing) return;
    transcribing = true;
    try {
      while (queue.length) {
        const audio = queue.shift() as Float32Array;
        try {
          const text = (await recognizer.transcribe(audio)).trim();
          if (stopped) return;
          if (text) cb.onUtterance?.(text);
          else cb.onPartial?.("");
        } catch (e) {
          cb.onError?.("辨識失敗：" + (e instanceof Error ? e.message : String(e)));
        }
      }
    } finally {
      transcribing = false;
    }
  };

  const onBlock = (block: Float32Array) => {
    if (stopped) return;
    const level = rms(block);
    const db = rmsToDb(level);
    cb.onLevel?.(Math.min(1, level * 4), db);
    if (muted) {
      lead = [];
      return;
    }
    if (!collecting) {
      lead.push(block.slice());
      if (lead.length > 6) lead.shift();
    } else {
      chunks.push(block.slice());
    }
    const events = vad.push(db, nowMs());
    for (const ev of events) {
      if (ev.type === "speech-start") {
        collecting = true;
        chunks = [...lead];
        lead = [];
        cb.onSpeechStart?.();
      } else if (ev.type === "speech-end") {
        finishUtterance();
        cb.onCountdown?.(null);
      } else if (ev.type === "noise") {
        dropUtterance = true;
        cb.onNoise?.();
      } else if (ev.type === "no-speech-timeout") {
        cb.onNoSpeech?.();
      }
    }
    if (vad.snapshot(nowMs()).spoke) cb.onCountdown?.(vad.snapshot(nowMs()).countdownSec);
  };

  let node: AudioNode | null = null;
  let processor: ScriptProcessorNode | null = null;
  try {
    if (typeof ac.audioWorklet?.addModule === "function" && typeof AudioWorkletNode !== "undefined") {
      const code = `
class XbMic extends AudioWorkletProcessor {
  constructor() { super(); this.buf = new Float32Array(1024); this.n = 0; }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (!ch) return true;
    for (let i = 0; i < ch.length; i++) {
      this.buf[this.n++] = ch[i];
      if (this.n === this.buf.length) { this.port.postMessage(this.buf.slice()); this.n = 0; }
    }
    return true;
  }
}
registerProcessor("xb-mic", XbMic);`;
      await ac.audioWorklet.addModule(URL.createObjectURL(new Blob([code], { type: "text/javascript" })));
      const worklet = new AudioWorkletNode(ac, "xb-mic");
      worklet.port.onmessage = (e: MessageEvent) => onBlock(e.data as Float32Array);
      source.connect(worklet);
      // 接到靜音輸出，確保 worklet 會被呼叫
      const sink = ac.createGain();
      sink.gain.value = 0;
      worklet.connect(sink);
      sink.connect(ac.destination);
      node = worklet;
    } else {
      throw new Error("no-worklet");
    }
  } catch {
    try {
      processor = ac.createScriptProcessor(2048, 1, 1);
      processor.onaudioprocess = (e) => onBlock(new Float32Array(e.inputBuffer.getChannelData(0)));
      source.connect(processor);
      processor.connect(ac.destination);
      node = processor;
    } catch (e) {
    stopTracks();
    void ac.close().catch(() => undefined);
    throw e;
    }
  }
  vad.reset(nowMs());

  return {
    engine: "moonshine",
    setMuted(m) {
      muted = m;
      if (m) {
        chunks = [];
        lead = [];
        collecting = false;
      }
      vad.reset(nowMs());
    },
    resume() {
      vad.reset(nowMs());
    },
    setSensitivity(s) {
      vad.setSensitivity(s);
    },
    setPauseSec(sec) {
      vad.setPauseSec(sec);
    },
    stop() {
      stopped = true;
      try {
        node?.disconnect();
        source.disconnect();
        if (processor) processor.onaudioprocess = null;
      } catch {}
      void ac.close().catch(() => undefined);
      stopTracks();
    },
  };
}
