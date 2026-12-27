// 小步陪玩 v1.3.0 路線 A：免手按的自適應音量偵測（VAD）與端點判斷。
//
// 借鏡 Muse Voice Autoplay v1.0.0 的做法：
// - 背景音量基底會跟著安靜時刻往下、慢慢往上，門檻＝基底＋靈敏度（高 +9 dB／中 +14 dB／低 +20 dB），並有最低門檻。
// - 聲音持續 150 ms 以上才算開始說話，避免按鍵聲、咳嗽誤判。
// - 說過話之後，靜音超過設定的停頓秒數（0.7～2.0 秒，預設 1.2 秒）就判定一句話結束。
// - 30 秒都沒人說話就暫停；一直很吵、遲遲沒有停頓（持續高噪）就不自動送出。
// 不碰 DOM，可單元測試。時間由呼叫端傳入。

export type Sensitivity = "high" | "mid" | "low";
export const SENSITIVITIES: Sensitivity[] = ["high", "mid", "low"];
export const SENSITIVITY_LABELS: Record<Sensitivity, string> = { high: "高（安靜環境）", mid: "中（預設）", low: "低（遊戲聲較大）" };

/** 高靈敏度只要比背景大 9 dB 就算人聲；低靈敏度要大 20 dB，比較不會被遊戲聲觸發。 */
export const SENSE_ABOVE_FLOOR_DB: Record<Sensitivity, number> = { high: 9, mid: 14, low: 20 };
export const MIN_VOICE_DB: Record<Sensitivity, number> = { high: -56, mid: -50, low: -44 };

export const VOICE_START_MS = 150;
export const PAUSE_MIN_SEC = 0.7;
export const PAUSE_MAX_SEC = 2.0;
export const PAUSE_DEFAULT_SEC = 1.2;
export const NO_SPEECH_PAUSE_MS = 30_000;
/** 持續高噪：一句話從開始到現在超過這麼久還沒出現停頓，視為背景噪音，不自動送出。 */
export const NOISE_GUARD_MS = 20_000;
/** 單句最長錄音，超過就直接結束這一句。 */
export const MAX_UTTERANCE_MS = 15_000;

export function isSensitivity(v: unknown): v is Sensitivity {
  return v === "high" || v === "mid" || v === "low";
}

export function clampPauseSec(v: unknown): number {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : NaN;
  if (!Number.isFinite(n)) return PAUSE_DEFAULT_SEC;
  return Math.round(Math.min(PAUSE_MAX_SEC, Math.max(PAUSE_MIN_SEC, n)) * 10) / 10;
}

/** 線性 RMS（0～1）轉 dBFS。 */
export function rmsToDb(rms: number): number {
  const v = Number.isFinite(rms) ? Math.max(0, rms) : 0;
  return Math.round(200 * Math.log10(v + 1e-6)) / 10;
}

export type VadEvent =
  | { type: "speech-start" }
  | { type: "speech-end"; durationMs: number }
  | { type: "noise"; durationMs: number }
  | { type: "no-speech-timeout" };

export type VadSnapshot = {
  db: number;
  floor: number | null;
  threshold: number;
  speaking: boolean;
  spoke: boolean;
  /** 說過話之後已經靜音多久（毫秒） */
  silentMs: number;
  /** 停頓倒數剩餘秒數；沒在一句話中為 null */
  countdownSec: number | null;
  paused: boolean;
};

export type VadOptions = {
  sensitivity?: Sensitivity;
  pauseSec?: number;
  noSpeechPauseMs?: number;
  noiseGuardMs?: number;
  maxUtteranceMs?: number;
};

export class AdaptiveVad {
  sensitivity: Sensitivity;
  pauseMs: number;
  private readonly noSpeechPauseMs: number;
  private readonly noiseGuardMs: number;
  private readonly maxUtteranceMs: number;
  private floor: number | null = null;
  private prevAt = 0;
  private loudSince = 0;
  private lastVoiceAt = 0;
  private speechStartAt = 0;
  private spoke = false;
  private listenSince = 0;
  private started = false;
  private paused = false;
  private lastDb = -120;
  private noiseLatched = false;

  constructor(opts: VadOptions = {}) {
    this.sensitivity = isSensitivity(opts.sensitivity) ? opts.sensitivity : "mid";
    this.pauseMs = clampPauseSec(opts.pauseSec ?? PAUSE_DEFAULT_SEC) * 1000;
    this.noSpeechPauseMs = opts.noSpeechPauseMs ?? NO_SPEECH_PAUSE_MS;
    this.noiseGuardMs = opts.noiseGuardMs ?? NOISE_GUARD_MS;
    this.maxUtteranceMs = opts.maxUtteranceMs ?? MAX_UTTERANCE_MS;
  }

  setSensitivity(s: unknown): void {
    if (isSensitivity(s)) this.sensitivity = s;
  }

  setPauseSec(sec: unknown): void {
    this.pauseMs = clampPauseSec(sec) * 1000;
  }

  /** 開始或重新開始聆聽（例如播報結束後再開麥）。 */
  reset(now: number): void {
    this.loudSince = 0;
    this.lastVoiceAt = 0;
    this.speechStartAt = 0;
    this.spoke = false;
    this.listenSince = now;
    this.started = true;
    this.paused = false;
    this.noiseLatched = false;
    this.prevAt = 0;
  }

  get isPaused(): boolean {
    return this.paused;
  }

  threshold(): number {
    const floor = this.floor ?? -55;
    return Math.max(floor + SENSE_ABOVE_FLOOR_DB[this.sensitivity], MIN_VOICE_DB[this.sensitivity]);
  }

  snapshot(now: number): VadSnapshot {
    const silentMs = this.spoke ? Math.max(0, now - this.lastVoiceAt) : 0;
    return {
      db: this.lastDb,
      floor: this.floor,
      threshold: this.threshold(),
      speaking: this.loudSince > 0,
      spoke: this.spoke,
      silentMs,
      countdownSec: this.spoke ? Math.max(0, (this.pauseMs - silentMs) / 1000) : null,
      paused: this.paused,
    };
  }

  /** 餵入一次音量（dB）。回傳這一次產生的事件（通常是空陣列）。 */
  push(db: number, now: number): VadEvent[] {
    const events: VadEvent[] = [];
    if (!this.started) this.reset(now);
    if (this.paused) return events;
    const level = Number.isFinite(db) ? db : -120;
    this.lastDb = level;
    const dt = this.prevAt ? Math.min(500, Math.max(0, now - this.prevAt)) : 50;
    this.prevAt = now;

    if (this.floor === null) this.floor = Math.min(level, -55);
    else if (level < this.floor) this.floor += (level - this.floor) * 0.3;
    else if (!this.spoke) this.floor += Math.min(level - this.floor, dt * 0.0006); // 每秒最多上升 0.6 dB
    else if (level < this.threshold()) this.floor += Math.min(level - this.floor, dt * 0.0006);

    const th = this.threshold();
    const loud = level >= th - (this.loudSince ? 4 : 0);
    if (loud) {
      this.loudSince = this.loudSince || now;
      if (!this.spoke && now - this.loudSince >= VOICE_START_MS) {
        this.spoke = true;
        this.speechStartAt = this.loudSince;
        events.push({ type: "speech-start" });
      }
      if (this.spoke) this.lastVoiceAt = now;
    } else {
      this.loudSince = 0;
    }

    if (this.spoke) {
      const silent = now - this.lastVoiceAt;
      const length = now - this.speechStartAt;
      if (silent >= this.pauseMs || length >= this.maxUtteranceMs) {
        const durationMs = Math.max(0, this.lastVoiceAt - this.speechStartAt);
        // 到了單句上限卻一直沒有停頓：比較像持續噪音，不當成一句話送出
        const endless = silent < this.pauseMs && length >= this.maxUtteranceMs;
        this.spoke = false;
        this.loudSince = 0;
        this.listenSince = now;
        events.push(endless ? { type: "noise", durationMs } : { type: "speech-end", durationMs });
      } else if (!this.noiseLatched && length >= this.noiseGuardMs && silent < this.pauseMs && this.floor !== null && this.floor > MIN_VOICE_DB[this.sensitivity]) {
        // 一直有聲音而且背景基底也被墊高：比較像持續噪音，不像一句話
        this.noiseLatched = true;
        events.push({ type: "noise", durationMs: length });
      }
    } else if (now - this.listenSince >= this.noSpeechPauseMs) {
      this.paused = true;
      events.push({ type: "no-speech-timeout" });
    }
    return events;
  }
}
