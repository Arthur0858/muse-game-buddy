// 小步陪玩 v1.3.0 路線 A：免手按的語音快捷詞。
//
// 借鏡 Muse Voice Autoplay：快捷詞只有在「整句就是這個詞」或「前面有停頓（標點或空白）」時才生效，
// 例如「安靜」會停播，但「這裡不安靜」不會。比對前會統一全形半形、大小寫與標點。
// 不碰 DOM，可單元測試。

export type VoiceCommand = "look" | "quiet" | "clear" | "end-handsfree";

export const VOICE_COMMANDS: Record<VoiceCommand, string[]> = {
  look: [
    "看畫面", "看看畫面", "看看這個", "看一下畫面", "看一下這個", "幫我看畫面",
    "look at screen", "look at the screen", "look at this", "look",
    "画面見て", "画面を見て", "がめんみて", "これ見て",
    "화면 봐", "화면봐",
  ],
  quiet: ["安靜", "安静", "停", "停止", "別說了", "别说了", "stop", "be quiet", "quiet", "静かにして", "しずかにして", "黙って", "조용히"],
  clear: ["清除", "重講", "重讲", "重新說", "clear", "入力クリア", "やり直し", "지워"],
  "end-handsfree": ["結束免手按", "结束免手按", "關閉免手按", "关闭免手按", "end hands free", "end handsfree", "stop hands free", "ループ終了", "会話終了", "핸즈프리 종료"],
};

const PAUSE_CHARS = /[\s。．.、，,！!？?…~～;；:：]/;
const STRIP = /[\s。．.、，,！!？?…~～;；:："'「」『』（）()]/g;

export function normalizeSpeech(text: unknown): string {
  if (typeof text !== "string") return "";
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
}

function bare(s: string): string {
  return s.replace(STRIP, "");
}

type Candidate = { action: VoiceCommand; phrase: string };

function candidates(): Candidate[] {
  const out: Candidate[] = [];
  for (const action of Object.keys(VOICE_COMMANDS) as VoiceCommand[]) {
    for (const p of VOICE_COMMANDS[action]) out.push({ action, phrase: bare(normalizeSpeech(p)) });
  }
  // 長的詞先比，避免「看」之類的短詞搶先
  return out.sort((a, b) => b.phrase.length - a.phrase.length);
}

const CANDIDATES = candidates();

export type CommandParse = {
  action: VoiceCommand | null;
  /** 拿掉快捷詞之後剩下的話 */
  text: string;
};

/**
 * 判斷一句話是否以快捷詞結尾。
 * - 整句就是快捷詞：生效。
 * - 快捷詞在句尾，而且前面緊接著標點或空白（代表有停頓）：生效，前面的內容保留。
 * - 快捷詞直接接在其他字後面（例如「這裡不安靜」）：不生效。
 */
export function parseVoiceCommand(raw: unknown): CommandParse {
  const original = typeof raw === "string" ? raw.trim() : "";
  if (!original) return { action: null, text: "" };
  const norm = normalizeSpeech(original).replace(/[。．.、，,！!？?…~～\s]+$/g, "");
  const whole = bare(norm);
  for (const c of CANDIDATES) {
    if (whole === c.phrase) return { action: c.action, text: "" };
  }
  // 句尾快捷詞：從原句尾端往前找，快捷詞起點前一個字必須是停頓符號
  for (const c of CANDIDATES) {
    for (let i = norm.length - 1; i > 0; i--) {
      const tail = bare(norm.slice(i));
      if (tail !== c.phrase) continue;
      const before = norm[i - 1] ?? "";
      if (!PAUSE_CHARS.test(before)) continue;
      // 英文的空白只是分詞，不算停頓；要有標點才算前面停過
      if (/\s/.test(before) && /[a-z]/.test(c.phrase) && /[a-z]/.test(norm[i - 2] ?? "")) continue;
      const head = original.slice(0, Math.min(original.length, i)).replace(/[\s。．.、，,！!？?…~～]+$/g, "").trim();
      return { action: c.action, text: head };
    }
  }
  return { action: null, text: original };
}
