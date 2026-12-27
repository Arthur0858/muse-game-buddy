// 小步陪玩 v1.3.0 路線 A：瀏覽器內的 Moonshine 串流語音辨識（ONNX Runtime Web）。
//
// 推論步驟移植自 nyosegawa/muse-talk（Apache-2.0）的 template/client/src/core/moonshine.ts，
// 該檔依照 Moonshine C++ 函式庫（MIT，Moonshine AI）的 moonshine-streaming-model.cpp 撰寫。
// 模型檔來自 Hugging Face 上固定版本的 moonshine-ai/moonshine-voice-assets（MIT），下載後核對 SHA-256 並存在瀏覽器快取。
// onnxruntime-web 不打包進 Space，而是在使用者打開免手按時才從 jsDelivr 動態載入；任何一步失敗都丟出錯誤，由呼叫端降級。

export type AsrLang = "zh" | "en" | "ja";

export const ORT_VERSION = "1.22.0";
export const ORT_MODULE_URL = "https://cdn.jsdelivr.net/npm/onnxruntime-web@" + ORT_VERSION + "/dist/ort.wasm.min.mjs";
export const ORT_WASM_BASE = "https://cdn.jsdelivr.net/npm/onnxruntime-web@" + ORT_VERSION + "/dist/";
export const MODEL_ROOT = "https://huggingface.co/moonshine-ai/moonshine-voice-assets/resolve/e318117203f245fda2ca0142db6b8c057d86671c/model/";
export const MODEL_PROBE_URL = MODEL_ROOT + "tiny-streaming-zh/quantized_26_11_07/tokenizer.bin";

type FileSpec = [name: string, size: number, sha256: string | null];

export const ASR_MODELS: Record<AsrLang, { folder: string; files: FileSpec[] }> = {
  zh: {
    folder: "tiny-streaming-zh/quantized_26_11_07",
    files: [
      ["adapter.ort", 1318472, "84d1bed88310f5b6dd452203bcaffb765f017a7d06da8d84a898235ef5c90e12"],
      ["cross_kv.ort", 1288120, "22c2261f3120b766a91deceb4f32ca0bef0a8f2b181509ad0dc9fe6adbd0c23a"],
      ["decoder_kv.ort", 19717336, "5caf9e4e9eaa39b93122338bfbad2917630afc51293f6229b935ae7df28bed33"],
      ["encoder.ort", 7674856, "0dbb59314c6009aaa65a183933cb2178b88b814c77973b7275d9070ded3a1dbd"],
      ["frontend.model.ort", 27608, null],
      ["frontend.weights.ort", 2090728, "ac56e8ee7780e1f254ee26f2d9c9a3b3c6cfd2f6822cb3944924ae321f86dc50"],
      ["tokenizer.bin", 74587, "f172da002a818b9968d5c7a995cc7c51acf2168331ab5f914b5b0860ceab8236"],
    ],
  },
  en: {
    folder: "tiny-streaming-en/quantized_26_11_07",
    files: [
      ["adapter.ort", 1319616, "c5f9f7cc98c27a965d8e200816f7e5c07b892712bb30cf07444bbde4ffd38199"],
      ["cross_kv.ort", 1287504, "5f68900da4ea20f40fbe67bbec36399f0d47faedbd7198b29abd9dc5f472ef9f"],
      ["decoder_kv.ort", 32748720, "6564f2c9a19de44195a53e336e07d05108f14babab57105d623bb68b79572d75"],
      ["encoder.ort", 7674856, "1d54417bdab3942b3faf953efaa9119443b95d9805129501541bc4c0580f3bca"],
      ["frontend.model.ort", 23392, null],
      ["frontend.weights.ort", 2093416, "55c91d7efab9f7506d7d753131cba72145ff016be3447319fe414a31e13f25b4"],
      ["tokenizer.bin", 249974, "6884b35fd6377d4c4d32336a0bc152f36b64d1e45b6503683cdc238250a8472d"],
    ],
  },
  ja: {
    folder: "tiny-streaming-ja/quantized_26_11_07",
    files: [
      ["adapter.ort", 1318472, "25f302e6203028e487d1b1f93db6fe5baf587373498062190160de70e0c4ae58"],
      ["cross_kv.ort", 1288120, "170ee70aeb3c82fd067193add0d1a8619cd16d4de80a5e0239dac12d956e8575"],
      ["decoder_kv.ort", 19717336, "ccc047610727f9fe039212a0b2370a7f970e80776376a229181a76998ff5af20"],
      ["encoder.ort", 7674856, "5a5236ce22421f0e80173b8469c5c773c9f8b8765844c37257e5a2083ea08305"],
      ["frontend.model.ort", 27608, null],
      ["frontend.weights.ort", 2093288, "673a7177f030da9ce948daa1af44ec5425b6f0825348aacb80f6a01c18e42a07"],
      ["tokenizer.bin", 101836, "9f2599f20c3a9b03d79dbe122e443647c6589ce8e5c73e65e5c5d6f73485d5de"],
    ],
  },
};

export function modelBytes(lang: AsrLang): number {
  return ASR_MODELS[lang].files.reduce((s, [, size]) => s + size, 0);
}

/** 選擇辨識模型語言：指定語言優先；auto 跟隨瀏覽器語系。韓文沒有小型串流模型，退回英文模型並在診斷中標示。 */
export function asrLanguageFor(mode: string | null | undefined, browserLang?: string | null): { lang: AsrLang; note: string | null } {
  const pick = (code: string): { lang: AsrLang; note: string | null } => {
    if (code.startsWith("ja")) return { lang: "ja", note: null };
    if (code.startsWith("en")) return { lang: "en", note: null };
    if (code.startsWith("ko")) return { lang: "en", note: "韓文沒有內建的小型串流模型，改用英文模型" };
    return { lang: "zh", note: null };
  };
  if (mode === "zh-TW" || mode === "zh-CN") return { lang: "zh", note: null };
  if (mode === "en" || mode === "ja") return { lang: mode, note: null };
  if (mode === "ko") return { lang: "en", note: "韓文沒有內建的小型串流模型，改用英文模型" };
  return pick((browserLang ?? "zh-TW").toLowerCase());
}

type Tensor = { data: unknown; dims: readonly number[] };
type Session = { run(feeds: Record<string, Tensor>): Promise<Record<string, Tensor>> };
type OrtLike = {
  InferenceSession: { create(bytes: Uint8Array, opts?: unknown): Promise<Session> };
  Tensor: new (type: string, data: unknown, dims: number[]) => Tensor;
  env: { wasm: { wasmPaths?: string; numThreads?: number; proxy?: boolean } };
};

const CACHE = "xiaobu-buddy-asr-v1";

async function sha256Hex(bytes: Uint8Array): Promise<string | null> {
  try {
    const subtle = globalThis.crypto?.subtle;
    if (!subtle) return null;
    const hash = new Uint8Array(await subtle.digest("SHA-256", bytes as Uint8Array<ArrayBuffer>));
    return Array.from(hash, (b) => b.toString(16).padStart(2, "0")).join("");
  } catch {
    return null;
  }
}

async function fetchModelFile(url: string, size: number, onBytes: (n: number) => void, timeoutMs: number): Promise<Uint8Array> {
  const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
  try {
    const res = await fetch(url, ctrl ? { signal: ctrl.signal } : undefined);
    if (!res.ok) throw new Error(url + "：" + res.status);
    const buf = new Uint8Array(await res.arrayBuffer());
    if (buf.length !== size) throw new Error(url + "：大小 " + buf.length + "，預期 " + size);
    onBytes(buf.length);
    return buf;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function fetchModelFiles(lang: AsrLang, progress: (fraction: number) => void, timeoutMs = 90_000): Promise<Record<string, Uint8Array>> {
  const { folder, files } = ASR_MODELS[lang];
  const total = modelBytes(lang);
  let cache: Cache | null = null;
  try {
    cache = typeof caches !== "undefined" ? await caches.open(CACHE) : null;
  } catch {
    cache = null;
  }
  let received = 0;
  const out: Record<string, Uint8Array> = {};
  for (const [name, size, sha] of files) {
    const key = "https://xiaobu-buddy.invalid/" + lang + "/" + name + "/" + size;
    let bytes: Uint8Array | null = null;
    try {
      const kept = await cache?.match(key);
      if (kept) bytes = new Uint8Array(await kept.arrayBuffer());
    } catch {
      bytes = null;
    }
    if (bytes && bytes.length === size) {
      received += size;
      progress(received / total);
    } else {
      bytes = await fetchModelFile(MODEL_ROOT + folder + "/" + name, size, (n) => {
        received += n;
        progress(Math.min(1, received / total));
      }, timeoutMs);
      if (sha) {
        const got = await sha256Hex(bytes);
        if (got && got !== sha) throw new Error(name + "：SHA-256 不符");
      }
      try {
        await cache?.put(key, new Response(bytes as Uint8Array<ArrayBuffer>));
      } catch {
        // 快取失敗只代表下次要重新下載
      }
    }
    out[name] = bytes;
  }
  return out;
}

function vocabulary(data: Uint8Array | undefined): Uint8Array[] {
  if (!data) throw new Error("tokenizer.bin 不存在");
  const header = data[0] === 0xff && data[1] === 0xff && data[2] === 0x42;
  const count = header ? new DataView(data.buffer, data.byteOffset).getUint32(8, true) : Infinity;
  const words: Uint8Array[] = [];
  let at = header ? 16 : 0;
  while (at < data.length && words.length < count) {
    let size = data[at++] as number;
    if (size >= 128) size += (data[at++] as number) * 128 - 128;
    words.push(data.subarray(at, at + size));
    at += size;
  }
  return words;
}

function textOf(tokens: number[], words: Uint8Array[]): string {
  const bytes: number[] = [];
  for (const token of tokens) {
    const word = words[token] ?? new Uint8Array();
    if (word.length > 2 && word[0] === 0x3c && word[word.length - 1] === 0x3e) continue;
    bytes.push(...word);
  }
  return new TextDecoder().decode(new Uint8Array(bytes)).replaceAll("▁", " ").trim();
}

function likeliest(logits: Tensor): number {
  const size = logits.dims[2] as number;
  const last = (logits.data as Float32Array).subarray(-size);
  let best = 0;
  for (let i = 1; i < size; i++) if ((last[i] as number) > (last[best] as number)) best = i;
  return best;
}

class Rows {
  length = 0;
  private data: Float32Array;
  constructor(readonly width: number) {
    this.data = new Float32Array(512 * width);
  }
  append(rows: Float32Array) {
    const used = this.length * this.width;
    if (used + rows.length > this.data.length) {
      const larger = new Float32Array(2 * (used + rows.length));
      larger.set(this.data.subarray(0, used));
      this.data = larger;
    }
    this.data.set(rows, used);
    this.length += rows.length / this.width;
  }
  from(start: number): Float32Array {
    return this.data.slice(start * this.width, this.length * this.width);
  }
}

const BOS = 1;
const EOS = 2;
const WIDTH = 320;
const LAYERS = 6;
const HEADS = 8;
const CONTEXT = 16;

export type StreamingRecognizer = {
  /** 辨識一整段 16 kHz 單聲道語音 */
  transcribe(samples: Float32Array): Promise<string>;
};

async function loadOrt(timeoutMs: number): Promise<OrtLike> {
  const load = import(/* @vite-ignore */ ORT_MODULE_URL) as Promise<OrtLike & { default?: OrtLike }>;
  const timeout = new Promise<never>((_, reject) => setTimeout(() => reject(new Error("載入語音辨識引擎逾時")), timeoutMs));
  const mod = await Promise.race([load, timeout]);
  const ort = (mod as { InferenceSession?: unknown }).InferenceSession ? (mod as OrtLike) : ((mod as { default?: OrtLike }).default as OrtLike);
  if (!ort?.InferenceSession) throw new Error("語音辨識引擎格式不符");
  ort.env.wasm.wasmPaths = ORT_WASM_BASE;
  ort.env.wasm.numThreads = 1; // 多執行緒需要 SharedArrayBuffer，Space 頁面沒有
  ort.env.wasm.proxy = false;
  return ort;
}

export async function createMoonshine(lang: AsrLang, progress: (fraction: number) => void = () => {}, timeoutMs = 60_000): Promise<StreamingRecognizer> {
  const ort = await loadOrt(timeoutMs);
  const files = await fetchModelFiles(lang, progress);
  const open = (name: string) => {
    const bytes = files[name];
    if (!bytes) throw new Error(name + " 不存在");
    return ort.InferenceSession.create(bytes, { executionProviders: ["wasm"] });
  };
  const words = vocabulary(files["tokenizer.bin"]);
  const perSecond = lang === "en" ? 6.5 : 13;
  const frontend = await open("frontend.model.ort");
  const weightsSession = await open("frontend.weights.ort");
  const weights = await weightsSession.run({});
  const encoder = await open("encoder.ort");
  const adapter = await open("adapter.ort");
  const cross = await open("cross_kv.ort");
  const decoder = await open("decoder_kv.ort");

  const floats = (data: Float32Array, dims: number[]) => new ort.Tensor("float32", data, dims);
  const integers = (values: number[], dims = [values.length]) => new ort.Tensor("int64", BigInt64Array.from(values, BigInt), dims);

  return {
    async transcribe(samples: Float32Array): Promise<string> {
      if (!samples.length) return "";
      let state: Record<string, Tensor> = {
        sample_buffer: floats(new Float32Array(79), [1, 79]),
        sample_len: integers([0]),
        conv1_buffer: floats(new Float32Array(WIDTH * 4), [1, WIDTH, 4]),
        conv2_buffer: floats(new Float32Array(2 * WIDTH * 4), [1, 2 * WIDTH, 4]),
        frame_count: integers([0]),
      };
      let cache = floats(new Float32Array(LAYERS * CONTEXT * WIDTH), [LAYERS, 1, CONTEXT, WIDTH]);
      const features = new Rows(WIDTH);
      const memory = new Rows(WIDTH);
      const CHUNK = 1600; // 100 ms
      for (let at = 0; at < samples.length; at += CHUNK) {
        const chunk = samples.subarray(at, Math.min(samples.length, at + CHUNK));
        const out = await frontend.run({ audio_chunk: floats(chunk, [1, chunk.length]), ...state, ...weights });
        state = Object.fromEntries(Object.keys(state).map((name) => [name, out[name + "_out"] as Tensor]));
        features.append(out.features?.data as Float32Array);
      }
      // 最後一次編碼：全部特徵都已穩定
      const done = memory.length;
      const stable = features.length;
      if (stable > done) {
        const window = features.from(done);
        const valid = Float32Array.from({ length: CONTEXT }, (_, i) => (i >= CONTEXT - done ? 1 : 0));
        const { encoded, cache_out } = await encoder.run({
          features: floats(window, [1, window.length / WIDTH, WIDTH]),
          cache,
          cache_valid: floats(valid, [CONTEXT]),
        });
        cache = cache_out as Tensor;
        void cache;
        const fresh = (encoded?.data as Float32Array).slice(0, (stable - done) * WIDTH);
        const { memory: mem } = await adapter.run({
          encoded: floats(fresh, [1, stable - done, WIDTH]),
          pos_offset: integers([done]),
        });
        memory.append(mem?.data as Float32Array);
      }
      if (memory.length === 0) return "";
      const kv = await cross.run({ memory: floats(memory.from(0), [1, memory.length, WIDTH]) });
      const empty = () => floats(new Float32Array(), [LAYERS, 1, HEADS, 0, WIDTH / HEADS]);
      let [kSelf, vSelf] = [empty(), empty()];
      const tokens: number[] = [];
      let token = BOS;
      const limit = Math.ceil((samples.length / 16000) * perSecond);
      for (let left = limit; left >= 0; left--) {
        const out = await decoder.run({
          token: integers([token], [1, 1]),
          k_self: kSelf,
          v_self: vSelf,
          out_k_cross: kv.k_cross as Tensor,
          out_v_cross: kv.v_cross as Tensor,
        });
        token = likeliest(out.logits as Tensor);
        if (token === EOS) break;
        tokens.push(token);
        [kSelf, vSelf] = [out.out_k_self as Tensor, out.out_v_self as Tensor];
      }
      return textOf(tokens, words);
    },
  };
}
