// 正式 MVP v1.0.0：逐句切分播報、聲線挑選、角色個性預設與提示詞、快路徑 vs 看圖路徑 payload。
// 執行：bun test tests/
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import {
  MAX_CHUNK_CHARS,
  normalizeVoiceSettings,
  pickVoice,
  sortVoices,
  splitSentences,
  voiceScore,
  waitForVoices,
} from "../mobile-space/client/src/core/speech";
import {
  DEFAULT_CHARACTER,
  PRESETS,
  buildCharacterPrompt,
  cleanName,
  fitWidth,
  loadCharacter,
  normalizeCharacter,
  saveCharacter,
} from "../mobile-space/client/src/core/character";
import { LIMITS, base64Bytes, buildTurnPayload } from "../mobile-space/client/src/core/payload";
import { companionPrompt, buddyPrompt } from "../mobile-space/server/src/prompt";

const readJson = (rel: string) => JSON.parse(readFileSync(new URL(rel, import.meta.url), "utf8"));
const chars = (s: string) => Array.from(s).length;
const b64 = (bytes: number) => "A".repeat(Math.ceil(bytes / 3) * 4);

describe("逐句切分播報", () => {
  test("中文句號、問號、驚嘆號切段，標點留在句尾", () => {
    expect(splitSentences("欸這隻好像怕火耶。要不要試試看？漂亮！")).toEqual(["欸這隻好像怕火耶。", "要不要試試看？", "漂亮！"]);
  });
  test("英文句點、問號、驚嘆號切段", () => {
    expect(splitSentences("Hello there! How are you? I am fine.")).toEqual(["Hello there!", "How are you?", "I am fine."]);
  });
  test("換行也算切段", () => {
    expect(splitSentences("第一句\n第二句")).toEqual(["第一句", "第二句"]);
  });
  test("連續標點與收尾引號不會切出空段", () => {
    expect(splitSentences("真的假的！？他說「好。」那就這樣")).toEqual(["真的假的！？", "他說「好。」", "那就這樣"]);
  });
  test("空字串、空白、非字串回傳空陣列", () => {
    expect(splitSentences("")).toEqual([]);
    expect(splitSentences("   \n ")).toEqual([]);
    expect(splitSentences(null)).toEqual([]);
    expect(splitSentences(undefined)).toEqual([]);
    expect(splitSentences(123)).toEqual([]);
  });
  test("沒有標點的短句原樣保留", () => {
    expect(splitSentences("我在看")).toEqual(["我在看"]);
  });
  test("過長句依逗號切，且每段不超過上限", () => {
    const long = "這隻王有三個階段，第一階段會放火球，第二階段會召喚小怪，第三階段速度會變很快，看到它蹲下的時候就是要放大招了，記得先拉開距離再找機會反擊。";
    const out = splitSentences(long);
    expect(out.length).toBeGreaterThan(1);
    for (const s of out) expect(chars(s)).toBeLessThanOrEqual(MAX_CHUNK_CHARS);
    expect(out.join("")).toBe(long);
  });
  test("過長且完全沒有標點的句子依長度硬切", () => {
    const long = "字".repeat(95);
    const out = splitSentences(long);
    expect(out.length).toBe(3);
    for (const s of out) expect(chars(s)).toBeLessThanOrEqual(MAX_CHUNK_CHARS);
    expect(out.join("")).toBe(long);
  });
  test("只有標點的片段不會單獨成為一段", () => {
    for (const s of splitSentences("好。。。嗯")) expect(/[\p{L}\p{N}]/u.test(s)).toBe(true);
  });
});

describe("聲線與語速音調", () => {
  const voices = [
    { name: "English", lang: "en-US", voiceURI: "en" },
    { name: "普通話", lang: "zh-CN", voiceURI: "cn" },
    { name: "粵語", lang: "zh-HK", voiceURI: "hk" },
    { name: "國語（臺灣）", lang: "zh_TW", voiceURI: "tw" },
  ];
  test("自動優先挑 zh-TW（含底線寫法）", () => {
    expect(pickVoice(voices)?.voiceURI).toBe("tw");
    expect(voiceScore(voices[3]!)).toBe(0);
  });
  test("指定的聲線存在就用指定的", () => {
    expect(pickVoice(voices, "hk")?.voiceURI).toBe("hk");
  });
  test("指定的聲線不存在時退回 zh-TW", () => {
    expect(pickVoice(voices, "missing")?.voiceURI).toBe("tw");
  });
  test("沒有中文聲線時回傳 null，使用系統預設", () => {
    expect(pickVoice([voices[0]!])).toBeNull();
  });
  test("v1.1.0：聲線清單列出所有語系，依語系代碼排序", () => {
    expect(sortVoices(voices).map((v) => v.voiceURI)).toEqual(["en", "cn", "hk", "tw"]);
  });
  test("語速夾在 0.6～1.6，音調夾在 0.6～1.6，壞值回 1（v1.4.0 角色卡語音範圍）", () => {
    expect(normalizeVoiceSettings({ rate: 3, pitch: 0.1 })).toEqual({ voiceURI: null, rate: 1.6, pitch: 0.6 });
    expect(normalizeVoiceSettings({ rate: "abc", pitch: Infinity })).toEqual({ voiceURI: null, rate: 1, pitch: 1 });
    expect(normalizeVoiceSettings({ rate: 1.2, pitch: 1.25, voiceURI: "tw" })).toEqual({ voiceURI: "tw", rate: 1.2, pitch: 1.25 });
  });
});

describe("角色個性預設與提示詞", () => {
  test("presets.json 有 4 種預設，順序與名稱正確", () => {
    expect(PRESETS.map((p) => p.label)).toEqual(["熱血隊友", "溫柔陪玩", "毒舌吐槽", "冷靜軍師"]);
    expect(readJson("../shared/presets.json")).toEqual(readJson("../mobile-space/client/src/core/presets.json"));
    expect(readJson("../shared/presets.json")).toEqual(readJson("../mobile-space/server/src/presets.json"));
  });
  test("預設角色是小步、溫柔陪玩、純聲音省電模式", () => {
    expect(DEFAULT_CHARACTER.name).toBe("小步");
    expect(DEFAULT_CHARACTER.presetId).toBe("gentle");
    expect(DEFAULT_CHARACTER.displayMode).toBe("voice-only");
  });
  test("每種個性組出的提示詞都帶名字、個性名稱與不編造規則", () => {
    for (const p of PRESETS) {
      const s = buildCharacterPrompt("阿光", p.id);
      expect(s).toContain("你是「阿光」");
      expect(s).toContain("個性預設：" + p.label);
      expect(s).toContain("不編造");
      expect(companionPrompt("阿光", p.id)).toContain("個性預設：" + p.label);
    }
  });
  test("前端與伺服器組出的角色提示詞一致", () => {
    // v1.1.0 起伺服器語言規則更詳細（含瀏覽器語系），兩邊不再逐字相同；共同的角色、個性與規則內容仍須一致
    const strip = (t: string) =>
      t
        .split("\n")
        .filter((l) => !l.startsWith("- 語言") && !l.startsWith("例子"))
        .join("\n");
    for (const p of PRESETS) expect(strip(buildCharacterPrompt("小步", p.id))).toBe(strip(companionPrompt("小步", p.id)));
  });
  test("未知個性退回溫柔陪玩；空白名字退回小步；過長名字截到 20 字", () => {
    expect(buildCharacterPrompt("", "nope")).toContain("你是「小步」");
    expect(buildCharacterPrompt("", "nope")).toContain("個性預設：溫柔陪玩");
    expect(chars(cleanName("名".repeat(30)))).toBe(20);
  });
  test("壞掉的設定資料回到預設，不會丟例外", () => {
    expect(normalizeCharacter(null)).toEqual(DEFAULT_CHARACTER);
    expect(normalizeCharacter({ name: 5, presetId: "x", avatarDataUrl: "javascript:alert(1)", displayMode: "avatar" })).toEqual(DEFAULT_CHARACTER);
    const storage = { getItem: () => "{壞掉的 json" };
    expect(loadCharacter(storage)).toEqual(DEFAULT_CHARACTER);
  });
  test("沒有形象圖時不能切到形象卡片顯示", () => {
    expect(normalizeCharacter({ displayMode: "avatar", avatarDataUrl: null }).displayMode).toBe("voice-only");
    const withAvatar = normalizeCharacter({ displayMode: "avatar", avatarDataUrl: "data:image/jpeg;base64,/9j/AAAA" });
    expect(withAvatar.displayMode).toBe("avatar");
  });
  test("設定可以存到本機再讀回", () => {
    const mem = new Map<string, string>();
    const storage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
    const c = normalizeCharacter({ name: "阿光", presetId: "calm", voice: { rate: 1.2, pitch: 0.9, voiceURI: null } });
    expect(saveCharacter(storage, c)).toBe(true);
    expect(loadCharacter(storage)).toEqual(c);
  });
  test("形象縮到最寬 256，不放大", () => {
    expect(fitWidth(1024, 768, 256)).toEqual({ width: 256, height: 192 });
    expect(fitWidth(100, 80, 256)).toEqual({ width: 100, height: 80 });
    expect(fitWidth(0, 80, 256)).toEqual({ width: 0, height: 0 });
  });
});

describe("快路徑 vs 看圖路徑 payload", () => {
  const c = DEFAULT_CHARACTER;
  test("按住聊聊：不附圖，帶文字", () => {
    const r = buildTurnPayload({ path: "chat", text: "這關好難喔", character: c });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.payload.imageBase64).toBeNull();
      expect(r.payload.trigger).toBe("chat");
      expect(r.payload.text).toBe("這關好難喔");
    }
  });
  test("按住聊聊：就算誤帶圖片也會移除，確保走快路徑", () => {
    const r = buildTurnPayload({ path: "chat", text: "嗨", imageBase64: b64(3000), character: c });
    expect(r.ok && r.payload.imageBase64).toBeNull();
    expect(r.ok && r.warnings.length).toBe(1);
  });
  test("按住聊聊：可以只帶錄音", () => {
    const r = buildTurnPayload({ path: "chat", audioBase64: b64(40_000), audioMime: "audio/webm;codecs=opus", character: c });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.payload.audioMime).toBe("audio/webm;codecs=opus");
  });
  test("按住聊聊：沒有文字也沒有錄音就拒絕", () => {
    expect(buildTurnPayload({ path: "chat", text: "  ", character: c }).ok).toBe(false);
  });
  test("看一下畫面：必須附圖", () => {
    expect(buildTurnPayload({ path: "look", character: c }).ok).toBe(false);
    const r = buildTurnPayload({ path: "look", imageBase64: "data:image/jpeg;base64," + b64(12_000), character: c });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.payload.imageBase64?.startsWith("data:")).toBe(false);
      expect(r.payload.trigger).toBe("look");
    }
  });
  test("自動陪看：必須附圖，trigger 預設 gate-pause", () => {
    expect(buildTurnPayload({ path: "auto", character: c }).ok).toBe(false);
    const r = buildTurnPayload({ path: "auto", trigger: "gate-change", imageBase64: b64(9000), character: c });
    expect(r.ok && r.payload.trigger).toBe("gate-change");
  });
  test("圖片超過 2 MiB 上限被拒絕", () => {
    expect(buildTurnPayload({ path: "look", imageBase64: b64(LIMITS.imageMaxBytes + 3000), character: c }).ok).toBe(false);
  });
  test("錄音超過 1.5 MiB 上限被拒絕", () => {
    expect(buildTurnPayload({ path: "chat", audioBase64: b64(LIMITS.audioMaxBytes + 3000), audioMime: "audio/mp4", character: c }).ok).toBe(false);
  });
  test("不支援的錄音格式被拒絕", () => {
    expect(buildTurnPayload({ path: "chat", audioBase64: b64(1000), audioMime: "video/mp4", character: c }).ok).toBe(false);
    expect(buildTurnPayload({ path: "chat", audioBase64: b64(1000), audioMime: null, character: c }).ok).toBe(false);
  });
  test("ogg 與 mp4 錄音格式允許", () => {
    expect(buildTurnPayload({ path: "chat", audioBase64: b64(1000), audioMime: "audio/ogg;codecs=opus", character: c }).ok).toBe(true);
    expect(buildTurnPayload({ path: "chat", audioBase64: b64(1000), audioMime: "audio/mp4", character: c }).ok).toBe(true);
  });
  test("非 base64 內容被拒絕", () => {
    expect(buildTurnPayload({ path: "look", imageBase64: "<script>", character: c }).ok).toBe(false);
  });
  test("payload 帶角色名字與個性，不帶形象圖", () => {
    const r = buildTurnPayload({ path: "chat", text: "嗨", character: normalizeCharacter({ name: "阿光", presetId: "snark", avatarDataUrl: "data:image/jpeg;base64,/9j/AAAA" }) });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.payload.characterName).toBe("阿光");
      expect(r.payload.presetId).toBe("snark");
      expect(JSON.stringify(r.payload)).not.toContain("data:image");
    }
  });
  test("文字超過 500 字會截斷", () => {
    const r = buildTurnPayload({ path: "chat", text: "字".repeat(700), character: c });
    expect(r.ok && r.payload.text.length).toBe(500);
  });
  test("base64 大小估算正確", () => {
    expect(base64Bytes("")).toBe(0);
    expect(base64Bytes(Buffer.from("hello").toString("base64"))).toBe(5);
    expect(base64Bytes(Buffer.from("hi").toString("base64"))).toBe(2);
  });
  test("送圖規格：最寬 576、品質 0.72、目標上限 180 KB（v1.2.1）", () => {
    expect(LIMITS.imageMaxWidth).toBe(576);
    expect(LIMITS.imageQuality).toBe(0.72);
    expect(LIMITS.imageTargetMinBytes).toBe(15000);
    expect(LIMITS.imageTargetMaxBytes).toBe(184320);
    expect(LIMITS.audioMaxSeconds).toBe(10);
  });
});

describe("伺服器任務提示詞", () => {
  test("有錄音時要求呼叫 getBuddyAudio，聽不懂要誠實說", () => {
    const s = buddyPrompt({ turnId: 3, trigger: "chat", path: "chat", userText: "", hasImage: false, hasAudio: true, audioMime: "audio/webm" });
    expect(s).toContain("getBuddyAudio");
    expect(s).toContain("heardAudio");
    expect(s).toContain("不要猜玩家說了什麼");
  });
  test("快路徑說明不要假裝看到畫面", () => {
    const s = buddyPrompt({ turnId: 1, trigger: "chat", path: "chat", userText: "嗨", hasImage: false, hasAudio: false });
    expect(s).toContain("不要假裝看到畫面");
    expect(s).not.toContain("getBuddyFrame");
  });
  test("看圖路徑要求呼叫 getBuddyFrame", () => {
    const s = buddyPrompt({ turnId: 2, trigger: "look", path: "look", userText: "", hasImage: true, hasAudio: false, presetId: "calm", characterName: "軍師" });
    expect(s).toContain("getBuddyFrame");
    expect(s).toContain("你是「軍師」");
  });
});

// ---------------- v1.1.0 多語音融合版 ----------------
import {
  detectReplyLanguage,
  filterVoicesByLanguage,
  pickBestVoice,
  resolveTargetLocale,
  splitIntoSpeechChunks,
  voiceLanguages,
} from "../mobile-space/client/src/core/speech";
import { languageRule as serverLanguageRule } from "../mobile-space/server/src/prompt";

const MULTI_VOICES = [
  { name: "English US", lang: "en-US", voiceURI: "en-us", default: true },
  { name: "English UK", lang: "en-GB", voiceURI: "en-gb" },
  { name: "普通话", lang: "zh-CN", voiceURI: "cn" },
  { name: "國語", lang: "zh-TW", voiceURI: "tw" },
  { name: "日本語", lang: "ja-JP", voiceURI: "ja" },
  { name: "한국어", lang: "ko-KR", voiceURI: "ko" },
  { name: "Français", lang: "fr-FR", voiceURI: "fr" },
];

describe("v1.1.0：detectReplyLanguage 回覆語言偵測", () => {
  test("繁體中文 → zh-TW", () => {
    expect(detectReplyLanguage("欸這隻好像怕火耶，你剛剛那招打下去它血掉滿多的。")).toBe("zh-TW");
  });
  test("簡體中文 → zh-CN", () => {
    expect(detectReplyLanguage("这个游戏很有意思，我们继续吧。")).toBe("zh-CN");
  });
  test("英文 → en-US", () => {
    expect(detectReplyLanguage("Nice shot! That boss is weak to fire.")).toBe("en-US");
  });
  test("日文（平假名、片假名）→ ja-JP", () => {
    expect(detectReplyLanguage("すごい！よくやったね。")).toBe("ja-JP");
    expect(detectReplyLanguage("ボスはダメージを受けた")).toBe("ja-JP");
  });
  test("韓文（諺文）→ ko-KR", () => {
    expect(detectReplyLanguage("대박! 잘했어.")).toBe("ko-KR");
  });
  test("混合：中文夾英文仍判中文；日文漢字加假名判日文", () => {
    expect(detectReplyLanguage("OK 這關好難，再試一次")).toBe("zh-TW");
    expect(detectReplyLanguage("OK 这个很难")).toBe("zh-CN");
    expect(detectReplyLanguage("レベル 5 クリア！")).toBe("ja-JP");
    expect(detectReplyLanguage("GG 잘했어")).toBe("ko-KR");
  });
  test("無法判斷時使用 fallback", () => {
    expect(detectReplyLanguage("", "ja-JP")).toBe("ja-JP");
    expect(detectReplyLanguage("123", "ko-KR")).toBe("ko-KR");
    // 「開始」的「開」是繁體專用字，改用繁簡同形的「你好」測試 fallback
    expect(detectReplyLanguage("你好", "zh-CN")).toBe("zh-CN");
    expect(detectReplyLanguage("你好", "zh-TW")).toBe("zh-TW");
  });
});

describe("v1.1.0：語言模式與目標語系", () => {
  test("auto 依回覆文字偵測", () => {
    expect(resolveTargetLocale("auto", "よくやったね", "en-US")).toBe("ja-JP");
    expect(resolveTargetLocale("auto", "잘했어", "en-US")).toBe("ko-KR");
  });
  test("指定語言模式優先於文字", () => {
    expect(resolveTargetLocale("en", "這關好難")).toBe("en-US");
    expect(resolveTargetLocale("zh-CN", "hello")).toBe("zh-CN");
    expect(resolveTargetLocale("ja", "hello")).toBe("ja-JP");
    expect(resolveTargetLocale("ko", "hello")).toBe("ko-KR");
  });
  test("預設角色語言模式是 auto", () => {
    expect(DEFAULT_CHARACTER.language).toBe("auto");
    expect(normalizeCharacter({ language: "ko" }).language).toBe("ko");
    expect(normalizeCharacter({ language: "fr" }).language).toBe("auto");
  });
  test("payload 帶語言模式與瀏覽器語系", () => {
    const r = buildTurnPayload({ path: "chat", text: "hi", character: normalizeCharacter({ language: "en" }), browserLanguage: "ja-JP" });
    expect(r.ok && r.payload.language).toBe("en");
    expect(r.ok && r.payload.browserLanguage).toBe("ja-JP");
    const bad = buildTurnPayload({ path: "chat", text: "hi", character: DEFAULT_CHARACTER, browserLanguage: "<bad>" });
    expect(bad.ok && bad.payload.browserLanguage).toBe("zh-TW");
  });
});

describe("v1.1.0：pickBestVoice 多語聲線挑選", () => {
  test("精準匹配各語系", () => {
    expect(pickBestVoice(MULTI_VOICES, "zh-TW")?.voiceURI).toBe("tw");
    expect(pickBestVoice(MULTI_VOICES, "zh-CN")?.voiceURI).toBe("cn");
    expect(pickBestVoice(MULTI_VOICES, "en-US")?.voiceURI).toBe("en-us");
    expect(pickBestVoice(MULTI_VOICES, "ja-JP")?.voiceURI).toBe("ja");
    expect(pickBestVoice(MULTI_VOICES, "ko-KR")?.voiceURI).toBe("ko");
  });
  test("使用者明確指定的任何語系聲線優先", () => {
    expect(pickBestVoice(MULTI_VOICES, "ja-JP", "fr")?.voiceURI).toBe("fr");
    expect(pickBestVoice(MULTI_VOICES, "zh-TW", "ko")?.voiceURI).toBe("ko");
  });
  test("指定聲線不存在時依目標語系挑", () => {
    expect(pickBestVoice(MULTI_VOICES, "ko-KR", "missing")?.voiceURI).toBe("ko");
  });
  test("沒有精準匹配時用同語族前綴", () => {
    expect(pickBestVoice(MULTI_VOICES, "en-AU")?.voiceURI).toBe("en-us");
    expect(pickBestVoice(MULTI_VOICES, "ja")?.voiceURI).toBe("ja");
    const noTw = MULTI_VOICES.filter((v) => v.voiceURI !== "tw");
    expect(pickBestVoice([...noTw, { name: "香港", lang: "zh-HK", voiceURI: "hk" }], "zh-TW")?.voiceURI).toBe("hk");
  });
  test("沒有同語族時用裝置預設聲線", () => {
    expect(pickBestVoice(MULTI_VOICES, "de-DE")?.voiceURI).toBe("en-us");
    expect(pickBestVoice(MULTI_VOICES.filter((v) => !v.default), "de-DE")).toBeNull();
  });
  test("聲線可依語言篩選，並列出所有語系代碼", () => {
    expect(filterVoicesByLanguage(MULTI_VOICES, "all").length).toBe(MULTI_VOICES.length);
    expect(filterVoicesByLanguage(MULTI_VOICES, "en").map((v) => v.voiceURI)).toEqual(["en-us", "en-gb"]);
    expect(filterVoicesByLanguage(MULTI_VOICES, "zh-TW").map((v) => v.voiceURI)).toEqual(["tw"]);
    expect(voiceLanguages(MULTI_VOICES)).toEqual(["en-GB", "en-US", "fr-FR", "ja-JP", "ko-KR", "zh-CN", "zh-TW"]);
  });
});

describe("v1.1.0：splitIntoSpeechChunks 多語切句", () => {
  test("英文句點切句，但不誤切小數點與版本號", () => {
    expect(splitIntoSpeechChunks("Nice shot. Your HP is 3.5 and version v1.1 is out. GG")).toEqual([
      "Nice shot.",
      "Your HP is 3.5 and version v1.1 is out.",
      "GG",
    ]);
  });
  test("小數點在句尾仍視為句尾", () => {
    expect(splitIntoSpeechChunks("It costs 3.5. Buy it.")).toEqual(["It costs 3.5.", "Buy it."]);
  });
  test("日文與韓文句點切句", () => {
    expect(splitIntoSpeechChunks("すごい！よくやったね。次もいこう。")).toEqual(["すごい！", "よくやったね。", "次もいこう。"]);
    expect(splitIntoSpeechChunks("대박! 잘했어. 다음 판 가자.")).toEqual(["대박!", "잘했어.", "다음 판 가자."]);
  });
  test("splitSentences 與 splitIntoSpeechChunks 結果相同", () => {
    const t = "Hello there. 這關好難。すごい！";
    expect(splitSentences(t)).toEqual(splitIntoSpeechChunks(t));
  });
});

describe("v1.1.0：多語提示詞組裝", () => {
  test("auto 模式要求跟隨玩家語言，不再寫死繁體中文", () => {
    const s = buddyPrompt({ turnId: 1, trigger: "chat", path: "chat", userText: "hello", hasImage: false, hasAudio: false, language: "auto", browserLanguage: "en-US" });
    expect(s).toContain("語言模式：auto");
    expect(s).toContain("跟隨玩家");
    expect(s).not.toContain("用繁體中文，一次最多");
  });
  test("auto 且玩家沒說話時使用瀏覽器語系", () => {
    const s = buddyPrompt({ turnId: 2, trigger: "gate-pause", path: "auto", userText: "", hasImage: true, hasAudio: false, language: "auto", browserLanguage: "ja-JP" });
    expect(s).toContain("玩家瀏覽器的語系（ja-JP）");
  });
  test("指定語系時明確要求該語系", () => {
    expect(serverLanguageRule("en")).toContain("English");
    expect(serverLanguageRule("ja")).toContain("日本語");
    expect(serverLanguageRule("ko")).toContain("한국어");
    expect(serverLanguageRule("zh-CN")).toContain("简体中文");
    expect(serverLanguageRule("zh-TW")).toContain("繁體中文");
    const s = buddyPrompt({ turnId: 3, trigger: "look", path: "look", userText: "", hasImage: true, hasAudio: false, language: "ko" });
    expect(s).toContain("語言模式：ko");
  });
  test("未知語言模式退回 auto", () => {
    expect(serverLanguageRule("fr")).toContain("auto");
  });
  test("4 種個性都有英文標籤與多語語氣指導", () => {
    for (const p of PRESETS) {
      expect(p.labelEn && p.labelEn.length > 0).toBe(true);
      expect(p.toneGuide && p.toneGuide.length > 0).toBe(true);
      expect(buildCharacterPrompt("小步", p.id, "en")).toContain(p.labelEn as string);
    }
  });
  test("前端角色提示詞依語言模式寫入語言規則", () => {
    expect(buildCharacterPrompt("小步", "gentle", "ja")).toContain("日本語");
    expect(buildCharacterPrompt("小步", "gentle", "auto")).toContain("跟隨玩家");
    expect(buildCharacterPrompt("小步", "gentle")).not.toContain("用繁體中文");
  });
});


describe("v1.2.0：Android Muse WebView speechSynthesis 事件防呆（Seeker 白屏修正）", () => {
  const g = globalThis as any;
  const saved = { window: g.window, hadWindow: "window" in g, utt: g.SpeechSynthesisUtterance, hadUtt: "SpeechSynthesisUtterance" in g };

  function install(synthObj: any) {
    g.window = { speechSynthesis: synthObj };
    g.SpeechSynthesisUtterance = function () {};
  }

  function restore() {
    if (saved.hadWindow) g.window = saved.window; else delete g.window;
    if (saved.hadUtt) g.SpeechSynthesisUtterance = saved.utt; else delete g.SpeechSynthesisUtterance;
  }

  /** 模擬聲線清單稍後才載入的 speechSynthesis。 */
  function fakeSynth(extra: Record<string, unknown>) {
    const state = { voices: [] as any[], added: [] as string[], removed: [] as string[] };
    const base: any = {
      getVoices: () => state.voices,
      onvoiceschanged: null,
      ...extra,
    };
    return { synth: base, state };
  }

  const laterVoice = { name: "國語", lang: "zh-TW", voiceURI: "tw", default: true, localService: true };

  for (const [label, bad] of [
    ["null", null],
    ["undefined", undefined],
    ["非函式物件", {}],
  ] as const) {
    test("addEventListener 為 " + label + " 時不拋錯，改掛 onvoiceschanged 並在聲線載入後回傳", async () => {
      const { synth, state } = fakeSynth({ addEventListener: bad, removeEventListener: bad });
      install(synth);
      try {
        let p: Promise<any> | undefined;
        // 注意：waitForVoices 內的 new Promise executor 若拋錯，會變成 promise rejection 而不是同步拋錯，
        // 所以除了同步不拋錯，後面還會 await，確認 promise 不會 reject。
        expect(() => { p = waitForVoices(500); }).not.toThrow();
        expect(typeof synth.onvoiceschanged).toBe("function");
        state.voices = [laterVoice];
        const t0 = Date.now();
        synth.onvoiceschanged(new Event("voiceschanged"));
        const voices = await p!;
        expect(voices.map((v: any) => v.voiceURI)).toEqual(["tw"]);
        expect(Date.now() - t0).toBeLessThan(400);
        // cleanup：還原原本的 onvoiceschanged
        expect(synth.onvoiceschanged).toBeNull();
      } finally {
        restore();
      }
    });
  }

  test("addEventListener 不是函式且沒有 onvoiceschanged 時，仍靠逾時回傳且不拋錯", async () => {
    const synth: any = { getVoices: () => [], addEventListener: null, removeEventListener: null };
    install(synth);
    try {
      const voices = await waitForVoices(20);
      expect(voices).toEqual([]);
    } finally {
      restore();
    }
  });

  test("掛上或讀取事件時拋錯，也會被 try/catch 接住並靠逾時回傳", async () => {
    const synth: any = {
      getVoices: () => [],
      get addEventListener() { throw new Error("blocked"); },
    };
    install(synth);
    try {
      const voices = await waitForVoices(20);
      expect(voices).toEqual([]);
    } finally {
      restore();
    }
  });

  test("addEventListener 是函式時照常使用事件監聽，cleanup 會移除", async () => {
    const listeners: Array<() => void> = [];
    const { synth, state } = fakeSynth({
      addEventListener: (type: string, fn: () => void) => { state.added.push(type); listeners.push(fn); },
      removeEventListener: (type: string, fn: () => void) => { state.removed.push(type); const i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); },
    });
    install(synth);
    try {
      const p = waitForVoices(500);
      expect(state.added).toEqual(["voiceschanged"]);
      expect(synth.onvoiceschanged).toBeNull();
      state.voices = [laterVoice];
      listeners[0]!();
      const voices = await p;
      expect(voices.map((v: any) => v.voiceURI)).toEqual(["tw"]);
      expect(state.removed).toEqual(["voiceschanged"]);
    } finally {
      restore();
    }
  });

  test("addEventListener 是函式但 removeEventListener 不是函式時，cleanup 不拋錯", async () => {
    const listeners: Array<() => void> = [];
    const { synth, state } = fakeSynth({
      addEventListener: (_type: string, fn: () => void) => { listeners.push(fn); },
      removeEventListener: null,
    });
    install(synth);
    try {
      const p = waitForVoices(500);
      state.voices = [laterVoice];
      listeners[0]!();
      const voices = await p;
      expect(voices.map((v: any) => v.voiceURI)).toEqual(["tw"]);
    } finally {
      restore();
    }
  });
});


// ---------------- v1.2.2：語音／聊聊鍵盤麥克風防呆 ----------------
import { SPEECH_START_TIMEOUT_MS, shouldUseKeyboardVoiceFallback } from "../mobile-space/client/src/core/speech";
import { listenOnce } from "../mobile-space/client/src/core/media";

const UA = {
  androidWebView:
    "Mozilla/5.0 (Linux; Android 16; Mobile Build/AP3A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.6778.135 Mobile Safari/537.36",
  metaMuseWebView:
    "Mozilla/5.0 (Linux; Android 16; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.6778.135 Mobile Safari/537.36 [FBAN/Muse;FBAV/1.0]",
  metaMuseNamed:
    "Mozilla/5.0 (Linux; Android 16; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.6778.135 Mobile Safari/537.36 Muse/2.0",
  androidChrome:
    "Mozilla/5.0 (Linux; Android 16; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.6778.135 Mobile Safari/537.36",
  desktopChrome:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  desktopSafari:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15",
};

describe("v1.2.2：shouldUseKeyboardVoiceFallback", () => {
  test("沒有 SpeechRecognition 時一律改用鍵盤麥克風", () => {
    for (const ua of Object.values(UA)) expect(shouldUseKeyboardVoiceFallback(ua, false)).toBe(true);
    expect(shouldUseKeyboardVoiceFallback("", false)).toBe(true);
  });

  test("Android WebView（; wv)）即使有 SpeechRecognition 也直接改用鍵盤麥克風", () => {
    expect(shouldUseKeyboardVoiceFallback(UA.androidWebView, true)).toBe(true);
  });

  test("Meta Muse WebView（Version/4.0、FBAN、Muse）直接改用鍵盤麥克風", () => {
    expect(shouldUseKeyboardVoiceFallback(UA.metaMuseWebView, true)).toBe(true);
    expect(shouldUseKeyboardVoiceFallback(UA.metaMuseNamed, true)).toBe(true);
    expect(shouldUseKeyboardVoiceFallback("Mozilla/5.0 (Linux; Android 15; Mobile) Aura/1.0", true)).toBe(true);
  });

  test("一般 Android Chrome 有 SpeechRecognition 時仍用系統語音辨識", () => {
    expect(shouldUseKeyboardVoiceFallback(UA.androidChrome, true)).toBe(false);
  });

  test("一般桌面 Chrome 有 SpeechRecognition 時用系統語音辨識，沒有時改用鍵盤", () => {
    expect(shouldUseKeyboardVoiceFallback(UA.desktopChrome, true)).toBe(false);
    expect(shouldUseKeyboardVoiceFallback(UA.desktopChrome, false)).toBe(true);
    // 桌面 Safari 的 Version/ 不算 Android WebView
    expect(shouldUseKeyboardVoiceFallback(UA.desktopSafari, true)).toBe(false);
  });

  test("App 有呼叫 shouldUseKeyboardVoiceFallback，ping 版本為 1.4.0", () => {
    const app = readFileSync(new URL("../mobile-space/client/src/App.tsx", import.meta.url), "utf8");
    expect(app).toContain("shouldUseKeyboardVoiceFallback(ua, !!speechRecognitionCtor())");
    expect(app).toContain("SPEECH_START_TIMEOUT_MS");
    expect(app).toContain("versionFooter");
    const actions = readFileSync(new URL("../mobile-space/server/src/actions.ts", import.meta.url), "utf8");
    expect(actions).toContain('version: "2.1.0"');
    expect(SPEECH_START_TIMEOUT_MS).toBe(2500);
  });
});

type FakeRec = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  onresult: unknown;
  onerror: unknown;
  onend: unknown;
  onstart: (() => void) | null;
};

async function withFakeRecognition<T>(make: () => FakeRec, fn: () => Promise<T>): Promise<T> {
  const g = globalThis as unknown as { window?: unknown; SpeechRecognition?: unknown };
  const prevWindow = g.window;
  const prevCtor = g.SpeechRecognition;
  if (typeof g.window === "undefined") g.window = globalThis;
  g.SpeechRecognition = function (this: unknown) {
    return make();
  };
  try {
    return await fn();
  } finally {
    g.SpeechRecognition = prevCtor;
    if (prevWindow === undefined) delete g.window;
  }
}

describe("v1.2.2：系統語音辨識 2.5 秒啟動保護", () => {
  test("2.5 秒內沒有 onstart 就以 start-timeout 結束，不會等到 6 秒", async () => {
    let stopped = 0;
    const r = await withFakeRecognition(
      () => ({ lang: "", interimResults: false, continuous: false, start: () => undefined, stop: () => { stopped++; }, onresult: null, onerror: null, onend: null, onstart: null }),
      () => listenOnce(6000, "zh-TW", 300).promise,
    );
    expect(r.error).toBe("start-timeout");
    expect(r.text).toBe("");
    expect(r.ms).toBeLessThan(2000);
    expect(stopped).toBeGreaterThan(0);
  });

  test("start() 拋錯時立刻以 start-timeout 結束", async () => {
    const r = await withFakeRecognition(
      () => ({ lang: "", interimResults: false, continuous: false, start: () => { throw new Error("not allowed"); }, stop: () => undefined, onresult: null, onerror: null, onend: null, onstart: null }),
      () => listenOnce(6000, "zh-TW", 2500).promise,
    );
    expect(r.error).toBe("start-timeout");
    expect(r.ms).toBeLessThan(1000);
  });

  test("有 onstart 時不會誤判為 start-timeout，結果照常回傳", async () => {
    const r = await withFakeRecognition(
      () => {
        const rec: FakeRec = {
          lang: "", interimResults: false, continuous: false,
          start: () => {
            setTimeout(() => {
              rec.onstart?.();
              (rec.onresult as (e: unknown) => void)?.({ results: [[{ transcript: "你好" }]] });
              (rec.onend as () => void)?.();
            }, 20);
          },
          stop: () => undefined, onresult: null, onerror: null, onend: null, onstart: null,
        };
        return rec;
      },
      () => listenOnce(6000, "zh-TW", 300).promise,
    );
    expect(r.error).toBeNull();
    expect(r.text).toBe("你好");
  });
});
