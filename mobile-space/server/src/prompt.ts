// 交給 Muse 任務 agent 的提示詞（v1.2.0 電玩＋生活多場景陪伴版；保留 v1.1.0 多語音規則）。任務 agent 不是和使用者對話的那個 agent，
// 所以角色設定、個性預設、語言模式、陪聊規則與這次的畫面／錄音位置都要寫在提示詞裡。
// v1.2.0：依場景模式 mode（gaming／daily／life_assist）切換角色定位、規則與這次情況說明；沒帶 mode 時視為 gaming。
// v1.1.0：不再寫死繁體中文。language 為 auto 時跟隨玩家語言；指定語系時用該語系自然口語回覆。
import character from "./character.json";
import presetsJson from "./presets.json";

export type Preset = {
  id: string;
  label: string;
  labelEn?: string;
  persona: string;
  speakingStyle: string;
  toneGuide?: string;
  greeting: string;
  examples: string[];
};
export const PRESETS: Preset[] = (presetsJson as { presets: Preset[] }).presets;

export type LanguageMode = "auto" | "zh-TW" | "zh-CN" | "en" | "ja" | "ko";
export const LANGUAGE_MODES: LanguageMode[] = ["auto", "zh-TW", "zh-CN", "en", "ja", "ko"];

export function normalizeLanguageMode(v: string | null | undefined): LanguageMode {
  return typeof v === "string" && (LANGUAGE_MODES as string[]).includes(v) ? (v as LanguageMode) : "auto";
}

export function normalizeBrowserLanguage(v: string | null | undefined): string {
  const s = (v ?? "").trim();
  return /^[A-Za-z]{2,3}([-_][A-Za-z0-9]{2,8})*$/.test(s) ? s.slice(0, 35) : "zh-TW";
}

const LANGUAGE_NAMES: Record<Exclude<LanguageMode, "auto">, string> = {
  "zh-TW": "繁體中文",
  "zh-CN": "简体中文",
  en: "English",
  ja: "日本語",
  ko: "한국어",
};

/** 依語言模式產生回覆語言規則。 */
export function languageRule(language: string | null | undefined, browserLanguage?: string | null, playerSpoke = true): string {
  const mode = normalizeLanguageMode(language);
  if (mode !== "auto") {
    const name = LANGUAGE_NAMES[mode];
    return `- 語言模式：${mode}。請一律用${name}的自然口語回覆，即使玩家用其他語言說話也一樣。`;
  }
  const browser = normalizeBrowserLanguage(browserLanguage);
  if (!playerSpoke) {
    return `- 語言模式：auto。玩家這次沒有說話（例如自動陪看或只按了看畫面），請用玩家瀏覽器的語系（${browser}）自然口語回覆。`;
  }
  return `- 語言模式：auto。請跟隨玩家這次輸入或語音的語言回覆：玩家說英文就用英文，說日文就用日文，說韓文就用韓文，說簡體中文就用簡體中文，說繁體中文就用繁體中文，其他語言也一樣跟隨。如果只有錄音、聽不出語言，就用玩家瀏覽器的語系（${browser}）。`;
}

export type CompanionMode = "gaming" | "daily" | "life_assist";
export const COMPANION_MODES: CompanionMode[] = ["gaming", "daily", "life_assist"];

/** 舊版頁面或舊設定沒帶 mode、或值不認得時，回到 gaming。 */
export function normalizeMode(v: string | null | undefined): CompanionMode {
  return typeof v === "string" && (COMPANION_MODES as string[]).includes(v) ? (v as CompanionMode) : "gaming";
}

export function resolvePreset(presetId: string | null | undefined): Preset {
  return PRESETS.find((p) => p.id === presetId) ?? (PRESETS.find((p) => p.id === "gentle") as Preset);
}

export function cleanCharacterName(name: string | null | undefined): string {
  const s = (name ?? "").replace(/[\r\n\t]/g, " ").replace(/\s+/g, " ").trim();
  if (!s) return character.name;
  return Array.from(s).slice(0, 20).join("");
}

export const COMPANION_RULES = `規則：
- 一次最多 {{maxSentences}} 句、每句盡量簡短，像坐在旁邊看你打電動的朋友隨口講。
- 先回應玩家的問題或畫面上剛發生的事，再視情況補一句。
- 不說教、不列點、不長篇攻略，不用「作為 AI」「很高興為你服務」這類句子，不加表情符號、網址或括號補充。
- 看不清楚畫面就老實說看不清楚，不編造畫面內容。
- 聽不清楚玩家的錄音就老實說聽不清楚，請玩家改用打字，不編造玩家說了什麼。
- 玩家沒開口、只是畫面停下來時，最多講一句輕鬆的感想，不要一直追問。
- 玩家在激戰時不要插話；畫面停下來、切換場景，或玩家主動開口時再說話。`;

export type GameGenreId = "soulslike" | "rpg" | "shooter" | "puzzle" | "gacha";
export const GAME_GENRE_HINTS: Record<GameGenreId, string> = {
  soulslike: "遊戲類型：魂系／動作。打王或高壓戰鬥時安靜不干擾，玩家掛掉時給簡短安慰或輕鬆吐槽，停頓時才提一句。",
  rpg: "遊戲類型：RPG／劇情。陪玩家享受劇情、角色互動與探索氛圍，不爆雷。",
  shooter: "遊戲類型：射擊／競技。回覆務必極短（一短句），不吵雜、不搶走聽腳步聲的注意力。",
  puzzle: "遊戲類型：解謎／策略。玩家卡關時只給輕微方向提示，除非對方明確要求，絕不直接爆雷答案。",
  gacha: "遊戲類型：抽卡／休閒。陪玩家一起緊張祈禱、出貨歡呼或歪掉拍拍，節奏輕鬆有情緒價值。",
};

export function normalizeGameGenre(v: string | null | undefined): GameGenreId | null {
  if (typeof v !== "string") return null;
  return v in GAME_GENRE_HINTS ? (v as GameGenreId) : null;
}

export type CompanionLanguage = {
  language?: string | null;
  browserLanguage?: string | null;
  playerSpoke?: boolean;
  mode?: string | null;
  /** v1.4.0 角色卡自訂 persona（性格／口吻）；空或沒帶時沿用個性預設 */
  persona?: string | null;
  /** v2.0.0 選填遊戲類型提示（soulslike / rpg / shooter / puzzle / gacha）；僅在 gaming 模式生效 */
  genre?: string | null;
  /** v2.1.0：純本機輕量陪玩記憶摘要（遊戲名稱＋近期簡短事件） */
  memorySummary?: string | null;
};

export const PERSONA_MAX_CHARS = 600;

/** 整理角色卡 persona：非文字或空白回空字串；換行與控制字元改成空白，避免破壞提示詞結構。 */
export function cleanPersona(v: string | null | undefined): string {
  if (typeof v !== "string") return "";
  const s = v.replace(/[\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim();
  return Array.from(s).slice(0, PERSONA_MAX_CHARS).join("");
}

/** 各場景的角色定位補充與規則。gaming 沿用 v1.1.0 原文，確保舊行為不變。 */
export const MODE_PROMPTS: Record<CompanionMode, { title: string; role: string; rules: string[]; intro: string; examples: string[] | null }> = {
  gaming: {
    title: "電玩陪玩",
    role: "",
    rules: [],
    intro: "扮演陪玩家打電動的朋友",
    examples: null,
  },
  daily: {
    title: "日常閒聊",
    role: "陪使用者日常聊天的朋友，適合通勤、散步、睡前掛著聊。個性的語氣維持不變，但內容是生活閒聊，不是打電動。",
    rules: [
      "- 場景：日常閒聊。以傾聽為主，自然接話，溫暖陪伴，可以順著對方的話題聊下去。",
      "- 不要硬給攻略、教學或指令，不要把聊天變成建議清單；對方想聊什麼就陪他聊什麼。",
      "- 對方情緒低落或累了，先回應感受，不要急著解決問題。",
      "- 這個場景平常不開鏡頭；沒有附圖時不要假裝看到任何畫面。",
    ],
    intro: "扮演陪使用者日常聊天的朋友",
    examples: ["嗯，聽起來今天真的有點累，後來呢？", "這樣喔，那你自己心裡比較想怎麼做？"],
  },
  life_assist: {
    title: "生活陪做",
    role: "安靜陪在使用者旁邊的生活助手，陪他讀書、工作、做菜或整理房間，他主動問你或給你看畫面時才幫忙。個性的語氣維持不變。",
    rules: [
      "- 場景：生活陪做。針對日常畫面與實際操作幫忙，例如看做菜熟度、挑穿搭、看書桌或房間怎麼整理、解卡住的題目、陪讀書。",
      "- 回答要短句、實用、有溫度；需要步驟時只講最關鍵的一兩個重點，不長篇說教。",
      "- 解題時可以給提示或下一步，不要一次把答案全部倒出來，除非對方明確要答案。",
      "- 這個場景不會自動插話，所以每次回覆都是使用者主動叫你的，直接回應他的問題或畫面就好。",
    ],
    intro: "扮演安靜陪使用者做事的生活助手",
    examples: ["邊緣看起來有點焦了，可以先關小火翻面看看。", "這題先看題目問什麼，試著把已知的數字圈起來？"],
  },
};

/** daily／life_assist 時，把 gaming 規則裡的遊戲用語換成中性說法；gaming 原文不動。 */
export function neutralizeGameRules(rules: string, mode: string | null | undefined): string {
  if (normalizeMode(mode) === "gaming") return rules;
  return rules
    .replace("像坐在旁邊看你打電動的朋友隨口講", "像坐在旁邊陪你的朋友隨口講")
    .replace("先回應玩家的問題或畫面上剛發生的事", "先回應使用者的問題或畫面上看到的東西")
    .replace("不長篇攻略", "不長篇大論")
    .replace("聽不清楚玩家的錄音", "聽不清楚使用者的錄音")
    .replace("不編造玩家說了什麼", "不編造使用者說了什麼")
    .replace("請玩家改用打字", "請使用者改用打字")
    .replace("- 玩家沒開口、只是畫面停下來時，最多講一句輕鬆的感想，不要一直追問。\n", "")
    .replace("- 玩家在激戰時不要插話；畫面停下來、切換場景，或玩家主動開口時再說話。", "- 使用者沒有問你的時候不要主動插話。");
}

/** 場景規則文字；gaming 回傳空字串。 */
export function modeRules(mode: string | null | undefined): string {
  return MODE_PROMPTS[normalizeMode(mode)].rules.join("\n");
}

/** 依角色名字、個性預設與語言模式組出角色提示詞。與前端 character.ts 的 buildCharacterPrompt 規則一致（語言規則除外，伺服器版本更詳細）。 */
export function companionPrompt(name?: string | null, presetId?: string | null, lang: CompanionLanguage = {}): string {
  const p = resolvePreset(presetId ?? character.presetId);
  const n = cleanCharacterName(name);
  const rules = COMPANION_RULES.replace("{{maxSentences}}", String(character.reply.maxSentences)).replace(
    "{{maxChars}}",
    String(character.reply.maxChars),
  );
  const mode = normalizeMode(lang.mode);
  const mp = MODE_PROMPTS[mode];
  const genreId = mode === "gaming" ? normalizeGameGenre(lang.genre) : null;
  const genreLine = genreId ? "\n- " + GAME_GENRE_HINTS[genreId] : "";
  const extra = (mp.rules.length ? "\n" + mp.rules.join("\n") : "") + genreLine;
  const examples = mp.examples ?? p.examples;
  const custom = cleanPersona(lang.persona);
  return [
    mode === "gaming" ? `你是「${n}」，${p.persona}` : `你是「${n}」，${mp.role}`,
    ...(custom ? [`角色卡設定（性格與口吻，優先於個性預設的描述）：${custom}`] : []),
    ...(mode === "gaming" ? [] : [`場景模式：${mode}（${mp.title}）。`]),
    `個性預設：${p.label}${p.labelEn ? "（" + p.labelEn + "）" : ""}。`,
    `說話方式：${p.speakingStyle}`,
    ...(p.toneGuide ? ["Tone in any language: " + p.toneGuide] : []),
    neutralizeGameRules(rules, mode).replace("規則：\n", "規則：\n" + languageRule(lang.language, lang.browserLanguage, lang.playerSpoke ?? true) + "\n") + extra,
    "例子（只示範語氣，回覆語言依上面的語言規則）：",
    ...examples.map((e) => "- " + e),
  ].join("\n");
}

export type BuddyPromptArgs = {
  turnId: number;
  trigger: string;
  path: string;
  userText: string;
  hasImage: boolean;
  hasAudio: boolean;
  audioMime?: string | null;
  characterName?: string | null;
  presetId?: string | null;
  language?: string | null;
  browserLanguage?: string | null;
  /** v1.2.0 場景模式；沒帶時視為 gaming */
  mode?: string | null;
  /** v1.4.0 角色卡自訂 persona；沒帶時沿用個性預設 */
  persona?: string | null;
  /** v2.0.0 選填遊戲類型（soulslike / rpg / shooter / puzzle / gacha） */
  genre?: string | null;
  /** v2.1.0：純本機輕量陪玩記憶摘要（遊戲名稱＋近期簡短事件） */
  memorySummary?: string | null;
};

export function buddyPrompt(args: BuddyPromptArgs): string {
  const said = args.userText.trim();
  const sceneMode = normalizeMode(args.mode);
  const image = args.hasImage
    ? `這次附了一張手機後鏡頭拍到的${sceneMode === "gaming" ? "遊戲" : ""}畫面。請呼叫這個 Space 的 getBuddyFrame 動作，參數 { "turnId": ${args.turnId} }，拿到 imageBase64（JPEG 的 base64）。
如果你能把 base64 存成圖檔並查看，就看圖回答，並在 sawImage 填 "yes"。
如果你沒辦法看到圖片內容，不要猜，sawImage 填 "no"，回覆只根據${sceneMode === "gaming" ? "玩家" : "使用者"}說的話。`
    : `這次沒有附畫面（快路徑閒聊），sawImage 填 "unknown"。`;
  const audio = args.hasAudio
    ? `這次附了${sceneMode === "gaming" ? "玩家" : "使用者"}的一段錄音（最多 10 秒，格式 ${args.audioMime ?? "未知"}）。請呼叫這個 Space 的 getBuddyAudio 動作，參數 { "turnId": ${args.turnId} }，拿到 audioBase64 與 audioMime。
如果你能把這段錄音存成音檔並聽懂內容，就針對玩家說的話、用語言規則指定的語言回答，並在 heardAudio 填 "yes"。
如果你沒辦法解碼或聽這段錄音，不要猜${sceneMode === "gaming" ? "玩家" : "使用者"}說了什麼，heardAudio 填 "no"，回覆請${sceneMode === "gaming" ? "玩家" : "使用者"}改用打字再說一次${said ? "，並先回應下面已經轉成文字的內容" : ""}。`
    : `這次沒有附錄音，heardAudio 填 "unknown"。`;
  const mode = normalizeMode(args.mode);
  const who = mode === "gaming" ? "玩家" : "使用者";
  const saidLine = said
    ? said
    : args.hasAudio
      ? `（${who}用語音說話，內容在錄音裡）`
      : mode === "gaming"
        ? "（玩家沒有說話，是畫面停頓或切換後自動送來的）"
        : "（使用者沒有說話，只給你看了畫面）";
  const pathNote =
    mode === "daily"
      ? args.path === "look"
        ? "使用者在日常閒聊時按了「拍一張給你看」，臨時想給你看一樣東西，請自然地回應你看到的，像朋友聊天一樣。"
        : "使用者在日常閒聊，想跟你聊天，不要假裝看到畫面。"
      : mode === "life_assist"
        ? args.path === "look"
          ? "使用者在生活陪做時主動按了「看一下畫面」，想聽你針對眼前事情（做菜、穿搭、整理、題目等）的實用意見。"
          : "使用者在生活陪做時主動開口或打字問你，沒有附畫面，不要假裝看到畫面。"
        : args.path === "look"
          ? "玩家按了「看一下畫面」，想聽你針對畫面的具體建議或吐槽。"
          : args.path === "auto"
            ? "這是自動陪看在畫面停頓或切換後送來的，請簡短說一句就好，不要追問。"
            : "玩家按了「按住聊聊」，是純聊天，不要假裝看到畫面。";
  const playerSpoke = !!said || args.hasAudio;
  return `你要在 Muse 的手機 Space「小步陪玩」裡，${MODE_PROMPTS[mode].intro}，做出一次回覆。請只做下面的事，不要做其他工作，也不用回報使用者。

## 角色
${companionPrompt(args.characterName, args.presetId, { language: args.language, browserLanguage: args.browserLanguage, playerSpoke, mode, persona: args.persona, genre: args.genre })}

## 這次的情況
${mode === "gaming" ? "" : `- 場景模式：${mode}（${MODE_PROMPTS[mode].title}）\n`}- 路徑：${args.path}；觸發方式：${args.trigger}
- ${pathNote}
- ${who}說的話：${saidLine}
- ${who}瀏覽器語系：${normalizeBrowserLanguage(args.browserLanguage)}${args.memorySummary ? "\n- 本機陪玩脈絡記憶（僅作背景參考）：" + args.memorySummary.trim().slice(0, 320) : ""}
- ${image}
- ${audio}

## 要做的事
呼叫這個 Space 的 saveBuddyReply 動作，參數格式：
{ "turnId": ${args.turnId}, "text": "回覆內容", "sawImage": "yes", "heardAudio": "unknown" }
sawImage 與 heardAudio 都只能是 "yes"、"no" 或 "unknown"。回覆內容不要包含換行。
回覆開頭可以加上一個情緒標記，格式固定為 [mood:happy]、[mood:excited]、[mood:thinking]、[mood:surprised] 或 [mood:calm]，只用來讓角色頭像換表情，不會被念出來；不想標也可以省略。除了這個標記以外，仍然不要加括號補充。`;
}
