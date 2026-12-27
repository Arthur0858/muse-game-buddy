// 小步陪玩 v2.1.0：角色卡精簡分享碼（X／Discord／Reddit 一鍵分享）與內建範本五語在地化。
//
// 安全與隱私原則：
// - 分享碼僅包含純文字角色設定與語速／音調，絕不包含本機圖片、Space blobs URL、裝置專屬 voiceURI 或任何個資。
// - 解碼嚴格檢查前綴、大小、JSON 結構與欄位上限，壞資料絕不崩潰。

import { cleanName, isPresetId, type PresetId } from "./character";
import {
  CARD_PITCH_MAX,
  CARD_PITCH_MIN,
  CARD_RATE_MAX,
  CARD_RATE_MIN,
  GREETING_MAX,
  PERSONA_MAX,
  STYLE_PROMPT_MAX,
  isVoiceLangFilter,
  type CharacterCard,
  type VoiceLangFilter,
} from "./cards";
import type { UiLocale } from "./i18n";
import { clamp } from "./speech";

export const SHARE_CODE_PREFIX = "XBC1:";
export const SHARE_CODE_MAX_CHARS = 4096;

export type ShareCardDraft = {
  name: string;
  presetId: PresetId;
  persona: string;
  greeting: string;
  stylePrompt: string;
  voice: {
    langFilter: VoiceLangFilter;
    rate: number;
    pitch: number;
  };
};

export type ShareDecodeResult =
  | { ok: true; draft: ShareCardDraft }
  | { ok: false; reason: "empty" | "too_long" | "bad_prefix" | "bad_encoding" | "bad_payload" };

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/[+]/g, "-").replace(/[/]/g, "_").replace(/=+$/, "");
}

function fromBase64Url(b64u: string): string {
  const b64 = b64u.replace(/-/g, "+").replace(/_/g, "/");
  const pad = b64.length % 4 === 0 ? "" : "=".repeat(4 - (b64.length % 4));
  const bin = atob(b64 + pad);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
}

/** 把角色卡編成可直接貼到 X / Discord / Reddit 的精簡分享碼（不含圖片與裝置 voiceURI）。 */
export function encodeCardShareCode(card: Pick<CharacterCard, "name" | "presetId" | "persona" | "greeting" | "stylePrompt" | "voice">): string {
  const payload = {
    v: 1,
    n: cleanName(card.name),
    p: isPresetId(card.presetId) ? card.presetId : "hotblood",
    d: String(card.persona || "").trim().slice(0, PERSONA_MAX),
    g: String(card.greeting || "").trim().slice(0, GREETING_MAX),
    s: String(card.stylePrompt || "").trim().slice(0, STYLE_PROMPT_MAX),
    lf: isVoiceLangFilter(card.voice?.langFilter) ? card.voice.langFilter : "all",
    r: Number(clamp(Number(card.voice?.rate ?? 1), CARD_RATE_MIN, CARD_RATE_MAX, 1).toFixed(2)),
    pi: Number(clamp(Number(card.voice?.pitch ?? 1), CARD_PITCH_MIN, CARD_PITCH_MAX, 1).toFixed(2)),
  };
  return SHARE_CODE_PREFIX + toBase64Url(JSON.stringify(payload));
}

/** 解碼並驗證精簡分享碼，任何壞輸入皆安全回傳 { ok: false, reason }。 */
export function decodeCardShareCode(raw: string): ShareDecodeResult {
  const text = String(raw || "").trim();
  if (!text) return { ok: false, reason: "empty" };
  if (text.length > SHARE_CODE_MAX_CHARS) return { ok: false, reason: "too_long" };
  if (!text.startsWith(SHARE_CODE_PREFIX)) return { ok: false, reason: "bad_prefix" };

  let parsed: unknown;
  try {
    const json = fromBase64Url(text.slice(SHARE_CODE_PREFIX.length).trim());
    parsed = JSON.parse(json);
  } catch {
    return { ok: false, reason: "bad_encoding" };
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, reason: "bad_payload" };
  }
  const o = parsed as Record<string, unknown>;
  if (o.v !== 1 || typeof o.n !== "string" || !o.n.trim()) {
    return { ok: false, reason: "bad_payload" };
  }

  return {
    ok: true,
    draft: {
      name: cleanName(o.n),
      presetId: isPresetId(o.p) ? o.p : "hotblood",
      persona: typeof o.d === "string" ? o.d.trim().slice(0, PERSONA_MAX) : "",
      greeting: typeof o.g === "string" ? o.g.trim().slice(0, GREETING_MAX) : "",
      stylePrompt: typeof o.s === "string" ? o.s.trim().slice(0, STYLE_PROMPT_MAX) : "",
      voice: {
        langFilter: isVoiceLangFilter(o.lf) ? o.lf : "all",
        rate: Number(clamp(typeof o.r === "number" ? o.r : 1, CARD_RATE_MIN, CARD_RATE_MAX, 1).toFixed(2)),
        pitch: Number(clamp(typeof o.pi === "number" ? o.pi : 1, CARD_PITCH_MIN, CARD_PITCH_MAX, 1).toFixed(2)),
      },
    },
  };
}

export type LocalizedTemplate = {
  id: PresetId;
  name: string;
  tagline: string;
  persona: string;
  greeting: string;
  stylePrompt: string;
};

const TEMPLATES: Record<UiLocale, LocalizedTemplate[]> = {
  "zh-TW": [
    { id: "hotblood", name: "小步（熱血）", tagline: "衝勁滿點、陪你一起喊好球", persona: "熱血直率、愛幫玩家加油打氣，看到神操作會超激動。", greeting: "來啦！今天要破哪一關？", stylePrompt: "日系動漫風元氣短髮女孩，穿奶油色帽T與耳機，乾淨暖色背景" },
    { id: "gentle", name: "晴晴（溫柔）", tagline: "軟萌治癒、下班陪聊首選", persona: "溫柔體貼、語氣輕柔，輸了也會先安慰你再慢慢想辦法。", greeting: "辛苦了，今天照你的節奏慢慢玩就好。", stylePrompt: "日系療癒系插畫風溫柔少女，針織毛衣與暖光，柔和粉彩" },
    { id: "snark", name: "阿朔（毒舌）", tagline: "嘴硬心軟、吐槽精準到位", persona: "帶點傲嬌與幽默吐槽，嘴上嫌棄其實最希望你贏。", greeting: "喔，又來挑戰了？這次可別再手滑囉。", stylePrompt: "日系立繪風俐落短髮少年，深藍外套、挑眉微笑，俐落線條" },
    { id: "calm", name: "白嵐（軍師）", tagline: "冷靜拆解、關鍵時刻給路線", persona: "沉著理性、簡潔分析局面與資源，關鍵時刻給出穩健建議。", greeting: "準備好了就開始，我幫你盯著局勢。", stylePrompt: "日系精細插畫風冷靜策士，銀灰短髮與眼鏡，清爽冷色調" },
  ],
  "zh-CN": [
    { id: "hotblood", name: "小步（热血）", tagline: "干劲十足，陪你一起喊漂亮", persona: "热血直率，喜欢帮玩家加油打气，看到神操作超激动。", greeting: "来啦！今天要打哪一关？", stylePrompt: "日系动漫风元气短发女孩，奶油色卫衣配耳机，干净暖色背景" },
    { id: "gentle", name: "晴晴（温柔）", tagline: "温暖治愈，下班陪聊首选", persona: "温柔体贴，语气温和，失误时先安慰你再一起想办法。", greeting: "辛苦啦，今天按你的节奏慢慢玩就好。", stylePrompt: "日系治愈插画风温柔少女，针织毛衣与暖光，柔和粉彩" },
    { id: "snark", name: "阿朔（毒舌）", tagline: "嘴硬心软，吐槽精准到位", persona: "带点傲娇与幽默吐槽，嘴上嫌弃其实最希望你赢。", greeting: "哟，又来挑战了？这次别再手滑啦。", stylePrompt: "日系立绘风利落短发少年，深蓝外套挑眉微笑，干净线条" },
    { id: "calm", name: "白岚（军师）", tagline: "冷静拆解，关键时刻给策略", persona: "沉着理性，简洁分析局面与资源，关键时刻给出稳健建议。", greeting: "准备好了就开始，我帮你盯着局势。", stylePrompt: "日系精细插画风冷静策士，银灰短发与眼镜，清爽冷色调" },
  ],
  en: [
    { id: "hotblood", name: "Xiaobu (Hype)", tagline: "High energy, celebrates every clutch play", persona: "Upbeat, passionate gaming buddy who cheers loud on clutch moments.", greeting: "Let's go! What are we beating today?", stylePrompt: "Anime style energetic short-haired girl in cream hoodie and headphones, clean warm background" },
    { id: "gentle", name: "Haru (Cozy)", tagline: "Warm & soothing, zero pressure", persona: "Kind, calming companion who comforts you after tough losses and keeps things cozy.", greeting: "Welcome back! Take it at your own pace today.", stylePrompt: "Soft anime illustration of a gentle girl in knit sweater with warm pastel lighting" },
    { id: "snark", name: "Saku (Witty)", tagline: "Playful teasing, secretly rooting for you", persona: "Sharp-tongued yet caring rival who roasts silly mistakes and secretly cheers when you win.", greeting: "Back for a rematch? Try not to fall off the map this time.", stylePrompt: "Crisp anime portrait of a witty short-haired character in navy jacket with a sly grin" },
    { id: "calm", name: "Ren (Tactician)", tagline: "Cool-headed calls under pressure", persona: "Composed, analytical strategist who spots patterns and gives concise tactical hints.", greeting: "Whenever you're ready—I'll watch the field.", stylePrompt: "Clean anime illustration of a calm silver-haired tactician with glasses, cool palette" },
  ],
  ja: [
    { id: "hotblood", name: "シャオブ（熱血）", tagline: "テンション全開、ナイスプレイを全力応援", persona: "元気で真っすぐな相棒。神プレイには全力で盛り上げてくれる。", greeting: "よし行こう！今日はどのステージを攻略する？", stylePrompt: "アニメ調の元気なショートヘアの女の子、クリーム色のパーカーとヘッドホン、温かい背景" },
    { id: "gentle", name: "ハル（癒やし）", tagline: "ふんわり優しい、まったり雑談向け", persona: "優しくて穏やか。負けてもまず労わってくれて、気楽に遊べる。", greeting: "お疲れさま。今日はマイペースにのんびり行こうね。", stylePrompt: "優しい雰囲気のアニメ調イラスト、ニットセーターと柔らかいパステル調の光" },
    { id: "snark", name: "サク（ツンデレ）", tagline: "鋭いツッコミ、でも本音は応援派", persona: "ちょっと毒舌でユーモアのある相棒。口では文句を言いつつ実は一番応援している。", greeting: "お、また挑戦？今度は変なミスするなよ。", stylePrompt: "シャープなアニメ立ち絵、紺ジャケットでニヤリと笑うショートヘアのキャラ" },
    { id: "calm", name: "レン（軍師）", tagline: "冷静な分析、勝負所で的確な一言", persona: "落ち着いていて理性的。状況とリソースを簡潔に整理して助言してくれる。", greeting: "準備ができたら始めよう。盤面は見ておくよ。", stylePrompt: "繊細なアニメ調の冷静な軍師、銀髪ショートと眼鏡、クールな色調" },
  ],
  ko: [
    { id: "hotblood", name: "샤오부 (열혈)", tagline: "텐션 폭발, 명장면마다 폭풍 리액션", persona: "에너지 넘치고 솔직한 게임 메이트. 멋진 플레이엔 진심으로 환호해 줘요.", greeting: "가보자! 오늘 어느 스테이지 깰 거야?", stylePrompt: "애니메이션 스타일의 활기찬 단발 소녀, 크림색 후드티와 헤드폰, 따뜻한 배경" },
    { id: "gentle", name: "하루 (힐링)", tagline: "포근하고 다정한 퇴근 후 힐링 메이트", persona: "다정하고 차분한 성격. 실수해도 먼저 위로해 주며 편안하게 함께해요.", greeting: "수고했어. 오늘은 편한 속도로 천천히 놀자.", stylePrompt: "부드러운 애니메이션 일러스트, 니트 스웨터를 입은 다정한 소녀, 따뜻한 파스텔 톤" },
    { id: "snark", name: "사쿠 (츤데레)", tagline: "유쾌한 팩폭, 속으론 누구보다 응원", persona: "장난기 어린 츤데레 메이트. 실수엔 재치 있게 놀리지만 이기면 누구보다 기뻐해요.", greeting: "어, 또 도전이야? 이번엔 헛디디지 마라.", stylePrompt: "깔끔한 애니메이션 스탠딩, 네이비 재킷에 짓궂은 미소를 짓는 단발 캐릭터" },
    { id: "calm", name: "렌 (책사)", tagline: "침착한 분석, 승부처에 딱 맞는 한마디", persona: "침착하고 이성적인 전략가. 상황과 자원을 간결하게 짚어줘요.", greeting: "준비되면 시작해. 흐름은 내가 보고 있을게.", stylePrompt: "정교한 애니메이션 스타일의 침착한 전략가, 은발 단발과 안경, 차분한 쿨톤" },
  ],
};

export function getLocalizedBuiltinTemplates(locale: UiLocale): LocalizedTemplate[] {
  return TEMPLATES[locale] ?? TEMPLATES.en;
}
