// 後鏡頭、單張 JPEG 擷取、按鍵錄音與語音辨識（手機版正式 MVP v1.0.0）。
// 每個函式都把錯誤轉成文字，讓診斷面板能顯示錯誤名稱與訊息。

export type DiagResult = {
  status: "PASS" | "FAIL" | "WARN" | "IDLE" | "RUNNING";
  message: string;
  ms: number | null;
};

export function errorText(e: unknown): string {
  if (e && typeof e === "object" && "name" in e) {
    const x = e as { name?: string; message?: string };
    return (x.name ?? "Error") + (x.message ? ": " + x.message : "");
  }
  return String(e);
}

export function now(): number {
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}

export type CameraInfo = {
  stream: MediaStream;
  label: string;
  facingMode: string | null;
  width: number;
  height: number;
  ms: number;
};

/** 開後鏡頭。facingMode 用 ideal，拿不到後鏡頭時仍可退到其他鏡頭，並在結果裡標示實際方向。 */
export async function openBackCamera(): Promise<CameraInfo> {
  const t0 = now();
  if (!navigator.mediaDevices?.getUserMedia) throw new Error("這個畫面沒有 mediaDevices.getUserMedia");
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
    audio: false,
  });
  const track = stream.getVideoTracks()[0];
  if (!track) throw new Error("沒有取得影像軌");
  const settings = track.getSettings ? track.getSettings() : {};
  return {
    stream,
    label: track.label || "(無名稱)",
    facingMode: (settings as { facingMode?: string }).facingMode ?? null,
    width: (settings as { width?: number }).width ?? 0,
    height: (settings as { height?: number }).height ?? 0,
    ms: Math.round(now() - t0),
  };
}

export function cameraAlive(stream: MediaStream | null): boolean {
  const track = stream?.getVideoTracks()[0];
  return !!track && track.readyState === "live" && !track.muted;
}

export function stopStream(stream: MediaStream | null): void {
  stream?.getTracks().forEach((t) => t.stop());
}

function canvasOf(video: HTMLVideoElement, maxWidth: number): HTMLCanvasElement {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh) throw new Error("鏡頭畫面還沒有尺寸");
  const scale = Math.min(1, maxWidth / vw);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(vw * scale));
  canvas.height = Math.max(1, Math.round(vh * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("無法建立 canvas");
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export type JpegShot = { dataUrl: string; base64: string; bytes: number; width: number; height: number; quality: number; ms: number };

/** v1.2.1 送圖規格：最寬 576 px、品質 0.72（Seeker 實測 384／0.55 太糊，看不清遊戲 HUD 與細字）。 */
export const SEND_JPEG_MAX_WIDTH = 576;
export const SEND_JPEG_QUALITY = 0.72;

/** v1.2.1：鏡頭剛開啟時，等約 400 ms 讓 Android 後鏡頭自動對焦穩定再擷取。 */
export const FOCUS_SETTLE_MS = 400;

/** 鏡頭在 openedAt 開啟；回傳還需要再等幾毫秒才對焦穩定（已穩定或沒有紀錄時為 0）。 */
export function focusSettleWaitMs(openedAt: number | null, nowMs: number, settleMs = FOCUS_SETTLE_MS): number {
  if (openedAt === null || !Number.isFinite(openedAt)) return 0;
  const elapsed = nowMs - openedAt;
  if (elapsed >= settleMs) return 0;
  return Math.max(0, Math.min(settleMs, settleMs - elapsed));
}

/** v1.2.1 主按鈕「語音／聊聊」的輸入策略：支援原生語音辨識就直接轉字；否則聚焦輸入框，引導用手機鍵盤麥克風。 */
export type VoiceChatStrategy = "native-speech" | "keyboard-voice";
export function voiceChatStrategy(hasSpeechRecognition: boolean): VoiceChatStrategy {
  return hasSpeechRecognition ? "native-speech" : "keyboard-voice";
}
export const KEYBOARD_VOICE_HINT =
  "可以直接說話喔：點下面的輸入框，再按手機鍵盤上的麥克風（例如 Gboard 語音輸入）說一句，轉成文字後按「送出」，大約 4 秒就會回覆並播報。";
export const NATIVE_SPEECH_HINT = "正在聽你說，說完就會送出…";

/**
 * 從預覽擷取一張壓縮 JPEG。
 * 超過 maxBytes（預設 2 MiB）時逐步降低品質；若指定 targetBytes，超過目標上限時也會降品質（最低 0.35）。
 */
export async function captureJpeg(
  video: HTMLVideoElement,
  maxWidth = SEND_JPEG_MAX_WIDTH,
  quality = SEND_JPEG_QUALITY,
  maxBytes = 2_097_152,
  targetBytes?: number,
): Promise<JpegShot> {
  const t0 = now();
  const canvas = canvasOf(video, maxWidth);
  let q = quality;
  let dataUrl = canvas.toDataURL("image/jpeg", q);
  let bytes = Math.floor(((dataUrl.split(",")[1] ?? "").length * 3) / 4);
  while (bytes > maxBytes && q > 0.2) {
    q = Math.round((q - 0.15) * 100) / 100;
    dataUrl = canvas.toDataURL("image/jpeg", q);
    bytes = Math.floor(((dataUrl.split(",")[1] ?? "").length * 3) / 4);
  }
  if (targetBytes) {
    while (bytes > targetBytes && q > 0.35) {
      q = Math.round((q - 0.1) * 100) / 100;
      dataUrl = canvas.toDataURL("image/jpeg", q);
      bytes = Math.floor(((dataUrl.split(",")[1] ?? "").length * 3) / 4);
    }
  }
  if (!dataUrl.startsWith("data:image/jpeg")) throw new Error("這個瀏覽器不能輸出 JPEG");
  return { dataUrl, base64: dataUrl.split(",")[1] ?? "", bytes, width: canvas.width, height: canvas.height, quality: q, ms: Math.round(now() - t0) };
}

/** 把使用者上傳或手動拍的圖片壓成 JPEG data URL（形象最寬 256 px）。 */
export async function compressImageFile(file: Blob, maxWidth: number, quality = 0.8): Promise<{ dataUrl: string; width: number; height: number; bytes: number }> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("圖片無法解碼"));
      img.src = url;
    });
    const scale = Math.min(1, maxWidth / Math.max(1, img.naturalWidth));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("無法建立 canvas");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", quality);
    if (!dataUrl.startsWith("data:image/jpeg")) throw new Error("這個瀏覽器不能輸出 JPEG");
    return { dataUrl, width: canvas.width, height: canvas.height, bytes: Math.floor(((dataUrl.split(",")[1] ?? "").length * 3) / 4) };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** 抽一張縮小灰階圖，給閘門比對。 */
export function grabGrayThumb(video: HTMLVideoElement, tw: number, th: number): Float64Array {
  const canvas = document.createElement("canvas");
  canvas.width = tw;
  canvas.height = th;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("無法建立 canvas");
  if (!video.videoWidth) throw new Error("鏡頭畫面還沒有尺寸");
  ctx.drawImage(video, 0, 0, tw, th);
  const data = ctx.getImageData(0, 0, tw, th).data;
  const out = new Float64Array(tw * th);
  for (let i = 0; i < out.length; i++) {
    out[i] = 0.299 * (data[i * 4] ?? 0) + 0.587 * (data[i * 4 + 1] ?? 0) + 0.114 * (data[i * 4 + 2] ?? 0);
  }
  return out;
}

export type MicInfo = { stream: MediaStream; label: string; ms: number };

export async function openMic(): Promise<MicInfo> {
  const t0 = now();
  if (!navigator.mediaDevices?.getUserMedia) throw new Error("這個畫面沒有 mediaDevices.getUserMedia");
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
  const track = stream.getAudioTracks()[0];
  if (!track) throw new Error("沒有取得聲音軌");
  return { stream, label: track.label || "(無名稱)", ms: Math.round(now() - t0) };
}

export type RecordResult = { bytes: number; mimeType: string; peak: number; ms: number };

/** 錄音一段時間，回傳大小與最大音量（0～1），用來確認麥克風真的收到聲音。 */
export async function recordFor(stream: MediaStream, ms: number): Promise<RecordResult> {
  const t0 = now();
  if (typeof MediaRecorder === "undefined") throw new Error("這個畫面沒有 MediaRecorder");
  const rec = new MediaRecorder(stream);
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => {
    if (e.data && e.data.size) chunks.push(e.data);
  };
  const meter = startMeter(stream);
  const done = new Promise<void>((resolve, reject) => {
    rec.onstop = () => resolve();
    rec.onerror = () => reject(new Error("錄音發生錯誤"));
  });
  rec.start();
  await new Promise((r) => setTimeout(r, ms));
  rec.stop();
  await done;
  const peak = await meter.stop();
  const blob = new Blob(chunks, { type: rec.mimeType });
  return { bytes: blob.size, mimeType: rec.mimeType || "(未知)", peak: Math.round(peak * 1000) / 1000, ms: Math.round(now() - t0) };
}

// ---------------- 音量錶 ----------------

type Meter = { stop: () => Promise<number> };

function startMeter(stream: MediaStream, onLevel?: (level: number) => void): Meter {
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  let peak = 0;
  let timer: number | undefined;
  let ac: AudioContext | null = null;
  if (AC) {
    try {
      ac = new AC();
      const src = ac.createMediaStreamSource(stream);
      const analyser = ac.createAnalyser();
      analyser.fftSize = 1024;
      src.connect(analyser);
      const buf = new Float32Array(analyser.fftSize);
      timer = window.setInterval(() => {
        analyser.getFloatTimeDomainData(buf);
        let sum = 0;
        let local = 0;
        for (const v of buf) {
          sum += v * v;
          local = Math.max(local, Math.abs(v));
        }
        peak = Math.max(peak, local);
        onLevel?.(Math.min(1, Math.sqrt(sum / buf.length) * 4));
      }, 60);
    } catch {
      ac = null;
    }
  }
  return {
    stop: async () => {
      if (timer) window.clearInterval(timer);
      await ac?.close().catch(() => undefined);
      onLevel?.(0);
      return peak;
    },
  };
}

// ---------------- 按鍵錄音（主要語音輸入） ----------------

export const MAX_RECORD_MS = 10_000;
const RECORD_MIME_CANDIDATES = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/ogg", "audio/mp4"];

export function pickRecorderMime(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;
  if (typeof MediaRecorder.isTypeSupported !== "function") return undefined;
  return RECORD_MIME_CANDIDATES.find((m) => MediaRecorder.isTypeSupported(m));
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result).split(",")[1] ?? "");
    fr.onerror = () => reject(new Error("錄音轉檔失敗"));
    fr.readAsDataURL(blob);
  });
}

export type VoiceClip = {
  base64: string;
  mimeType: string;
  bytes: number;
  durationMs: number;
  peak: number;
  /** 支援 SpeechRecognition 的環境同時轉出的文字；Android Muse WebView 不支援，通常是空字串 */
  transcript: string;
  reachedLimit: boolean;
};

export type HoldRecording = {
  /** 停止並取得錄音 */
  stop: () => Promise<VoiceClip>;
  /** 放棄這次錄音 */
  cancel: () => void;
};

/**
 * 開始按鍵錄音：MediaRecorder 錄壓縮音檔（webm／ogg／mp4），最多 10 秒自動停止。
 * 支援 SpeechRecognition 的環境同時開即時轉字；不支援就只錄檔。
 */
export async function startHoldRecording(opts: {
  maxMs?: number;
  onLevel?: (level: number) => void;
  onLimit?: () => void;
  onTranscript?: (text: string) => void;
  /** v1.1.0：語音辨識語言，跟隨使用者所選語言；auto 時用瀏覽器語系 */
  recognitionLang?: string;
} = {}): Promise<HoldRecording> {
  if (typeof MediaRecorder === "undefined") throw new Error("這個畫面沒有 MediaRecorder，請改用打字");
  const maxMs = Math.min(MAX_RECORD_MS, opts.maxMs ?? MAX_RECORD_MS);
  const mic = await openMic();
  const mime = pickRecorderMime();
  const rec = mime ? new MediaRecorder(mic.stream, { mimeType: mime, audioBitsPerSecond: 32_000 }) : new MediaRecorder(mic.stream);
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => {
    if (e.data && e.data.size) chunks.push(e.data);
  };
  const meter = startMeter(mic.stream, opts.onLevel);
  const t0 = now();
  let reachedLimit = false;
  let transcript = "";
  const listener = speechRecognitionCtor() ? listenOnce(maxMs + 500, opts.recognitionLang) : null;
  if (listener) {
    void listener.promise.then((r) => {
      transcript = r.text;
      if (r.text) opts.onTranscript?.(r.text);
    });
  }
  const stopped = new Promise<void>((resolve) => {
    rec.onstop = () => resolve();
    rec.onerror = () => resolve();
  });
  rec.start(250);
  const limitTimer = window.setTimeout(() => {
    reachedLimit = true;
    if (rec.state !== "inactive") rec.stop();
    opts.onLimit?.();
  }, maxMs);

  let finished: Promise<VoiceClip> | null = null;
  const finish = (keep: boolean): Promise<VoiceClip> => {
    if (finished) return finished;
    finished = (async () => {
      window.clearTimeout(limitTimer);
      if (rec.state !== "inactive") {
        try {
          rec.stop();
        } catch {
          // 已停止
        }
      }
      await stopped;
      listener?.stop();
      if (listener) {
        const r = await Promise.race([listener.promise, new Promise<null>((res) => setTimeout(() => res(null), 800))]);
        if (r?.text) transcript = r.text;
      }
      const peak = await meter.stop();
      stopStream(mic.stream);
      const type = rec.mimeType || mime || "audio/webm";
      const blob = new Blob(chunks, { type });
      return {
        base64: keep ? await blobToBase64(blob) : "",
        mimeType: type,
        bytes: keep ? blob.size : 0,
        durationMs: Math.round(now() - t0),
        peak: Math.round(peak * 1000) / 1000,
        transcript: keep ? transcript : "",
        reachedLimit,
      };
    })();
    return finished;
  };
  return { stop: () => finish(true), cancel: () => void finish(false) };
}

// ---------------- 語音辨識（只在支援的環境搭配使用） ----------------

type RecognitionLike = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  /** v1.2.2：辨識真正開始時觸發；部分 WebView 不會觸發 */
  onstart?: (() => void) | null;
};

export function speechRecognitionCtor(): (new () => RecognitionLike) | null {
  const w = window as unknown as { SpeechRecognition?: new () => RecognitionLike; webkitSpeechRecognition?: new () => RecognitionLike };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export type ListenResult = { supported: boolean; text: string; error: string | null; ms: number };

/** 用裝置內建語音辨識聽一句。lang 跟隨使用者所選語言；未指定時用瀏覽器語系，再不然用 en-US。不支援時 supported=false。 */
/**
 * v1.2.2：startTimeoutMs 大於 0 時，若這麼多毫秒內沒有 onstart（或 start() 拋錯），
 * 立刻停止辨識並以 error "start-timeout" 結束，呼叫端可馬上退回鍵盤輸入。
 */
export function listenOnce(timeoutMs = 6000, lang?: string, startTimeoutMs = 0): { promise: Promise<ListenResult>; stop: () => void } {
  const Ctor = speechRecognitionCtor();
  const t0 = now();
  if (!Ctor) {
    return { promise: Promise.resolve({ supported: false, text: "", error: "這個畫面沒有 Web Speech 語音辨識", ms: 0 }), stop: () => undefined };
  }
  const rec = new Ctor();
  const browserLang = typeof navigator !== "undefined" && navigator.language ? navigator.language : "en-US";
  rec.lang = lang && lang.trim() ? lang.trim() : browserLang;
  rec.interimResults = false;
  rec.continuous = false;
  let text = "";
  let error: string | null = null;
  const promise = new Promise<ListenResult>((resolve) => {
    let settled = false;
    let started = false;
    let startTimer: number | undefined;
    const finish = (result: ListenResult) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      if (startTimer !== undefined) window.clearTimeout(startTimer);
      resolve(result);
    };
    const timer = window.setTimeout(() => {
      try {
        rec.stop();
      } catch {
        // 已經停了
      }
    }, timeoutMs);
    rec.onresult = (e) => {
      const parts: string[] = [];
      for (let i = 0; i < e.results.length; i++) parts.push(e.results[i]?.[0]?.transcript ?? "");
      text = parts.join("").trim();
    };
    rec.onerror = (e) => {
      error = e.error;
    };
    rec.onstart = () => {
      started = true;
      if (startTimer !== undefined) window.clearTimeout(startTimer);
    };
    rec.onend = () => {
      finish({ supported: true, text, error, ms: Math.round(now() - t0) });
    };
    if (startTimeoutMs > 0) {
      startTimer = window.setTimeout(() => {
        if (started || settled) return;
        error = "start-timeout";
        try {
          rec.stop();
        } catch {
          // 已經停了
        }
        // 不等 onend：部分環境 stop() 後也不會觸發 onend
        finish({ supported: true, text: "", error: "start-timeout", ms: Math.round(now() - t0) });
      }, startTimeoutMs);
    }
    try {
      rec.start();
    } catch (e) {
      finish({ supported: true, text: "", error: startTimeoutMs > 0 ? "start-timeout" : errorText(e), ms: Math.round(now() - t0) });
    }
  });
  return {
    promise,
    stop: () => {
      try {
        rec.stop();
      } catch {
        // 已經停了
      }
    },
  };
}
