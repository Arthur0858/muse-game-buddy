// JSON 格式與 schema 一致性驗證（v1.2.0，含場景模式）。執行：bun tests/validate-json.ts
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import Ajv2020 from "ajv/dist/2020";
import addFormats from "ajv-formats";
import { rulesFromJson, DEFAULT_GATE_RULES } from "../mobile-space/client/src/core/gate";

const root = new URL("..", import.meta.url).pathname;
const files: string[] = [];
(function walk(d: string) {
  for (const n of readdirSync(d)) {
    if (n === "node_modules" || n === "android-test") continue;
    const p = join(d, n);
    if (statSync(p).isDirectory()) walk(p);
    else if (n.endsWith(".json")) files.push(p);
  }
})(root);

let pass = 0;
let fail = 0;
const ok = (cond: boolean, msg: string) => {
  if (cond) { pass++; console.log("PASS " + msg); } else { fail++; console.log("FAIL " + msg); }
};
const parsed: Record<string, any> = {};
for (const f of files) {
  const rel = relative(root, f);
  try { parsed[rel] = JSON.parse(readFileSync(f, "utf8")); ok(true, rel + " 是合法 JSON"); }
  catch (e) { ok(false, rel + " JSON 解析失敗：" + String(e)); }
}

const schema = parsed["shared/character.schema.json"];
const ajv = new Ajv2020({ allErrors: true, strict: false });
addFormats(ajv);
let validate: any;
try { validate = ajv.compile(schema); ok(true, "character.schema.json 本身是合法的 JSON Schema 2020-12"); }
catch (e) { ok(false, "character.schema.json 不是合法 schema：" + String(e)); }
if (validate) {
  for (const rel of ["mobile-space/server/src/character.json", "shared/character.schema.json"]) {
    if (rel.endsWith("schema.json")) continue;
    const good = validate(parsed[rel]);
    ok(good, rel + " 符合 character.schema.json" + (good ? "" : "：" + ajv.errorsText(validate.errors)));
  }
  for (const ex of schema.examples ?? []) {
    const good = validate(ex);
    ok(good, "character.schema.json examples[" + ex.id + "] 符合 schema" + (good ? "" : "：" + ajv.errorsText(validate.errors)));
  }
  // 前端設定轉成 schema 格式也要合法
  const ui = { ...parsed["mobile-space/server/src/character.json"], name: "阿光", presetId: "snark",
    presentation: { mode: "avatar", avatar: { enabled: true, singleImage: "data:image/jpeg;base64,/9j/4AAQ", expressions: [] } },
    voice: { preferred: "speech-synthesis", fallback: "none", rate: 1.2, pitch: 0.9, voiceURI: null } };
  ok(validate(ui), "自訂單圖形象＋個性的角色設定符合 schema" + (validate(ui) ? "" : "：" + ajv.errorsText(validate.errors)));
  ok(!validate({ ...ui, presetId: "unknown" }), "schema 會拒絕未知的 presetId");
  ok(!validate({ ...ui, voice: { ...ui.voice, rate: 2 } }), "schema 會拒絕超出 0.8～1.4 的語速");
  for (const lang of ["auto", "zh-TW", "zh-CN", "en", "ja", "ko"]) ok(validate({ ...ui, language: lang }), "schema 接受語言模式 " + lang);
  ok(!validate({ ...ui, language: "fr" }), "schema 會拒絕不在清單內的語言模式");
  ok(parsed["mobile-space/server/src/character.json"]?.language === "auto", "character.json 預設語言模式為 auto");
}

const presets = parsed["shared/presets.json"];
ok(JSON.stringify(presets) === JSON.stringify(parsed["mobile-space/client/src/core/presets.json"]), "client 的 presets.json 與 shared/presets.json 相同");
ok(JSON.stringify(presets) === JSON.stringify(parsed["mobile-space/server/src/presets.json"]), "server 的 presets.json 與 shared/presets.json 相同");
const ids = (presets?.presets ?? []).map((p: any) => p.id);
ok(JSON.stringify(ids) === JSON.stringify(["hotblood", "gentle", "snark", "calm"]), "presets.json 有 4 種個性：" + ids.join(", "));
ok(JSON.stringify(ids) === JSON.stringify(schema?.properties?.presetId?.enum), "presets.json 的 id 與 schema presetId 列舉一致");
ok((presets?.presets ?? []).every((p: any) => p.label && p.persona && p.speakingStyle && p.greeting && Array.isArray(p.examples)), "每個個性都有 label、persona、speakingStyle、greeting、examples");
ok((presets?.presets ?? []).every((p: any) => p.labelEn && p.toneGuide), "每個個性都有英文標籤 labelEn 與多語語氣指導 toneGuide");
ok(ids.includes(presets?.defaultPresetId), "presets.json 的 defaultPresetId 存在");
ok(parsed["mobile-space/server/src/character.json"]?.presetId === presets?.defaultPresetId, "character.json 的 presetId 等於預設個性");

const gate = parsed["shared/gate-rules.json"];
ok(JSON.stringify(rulesFromJson(gate)) === JSON.stringify(DEFAULT_GATE_RULES), "gate-rules.json 與 gate.ts 預設值一致");
ok(gate?.timing?.cooldownMs === 25000 && gate?.timing?.maxAutoSendsPerMinute === 2, "gate-rules.json 冷卻 25 秒、每分鐘最多 2 次");
ok(gate?.send?.jpegMaxWidth === 576 && gate?.send?.jpegQuality === 0.72, "gate-rules.json 送圖最寬 576、品質 0.72");

// ---------------- v1.2.0 場景模式 ----------------
if (validate) {
  const base = parsed["mobile-space/server/src/character.json"];
  for (const m of ["gaming", "daily", "life_assist"]) ok(validate({ ...base, mode: m }), "schema 接受場景模式 " + m);
  ok(!validate({ ...base, mode: "study" }), "schema 會拒絕未知的場景模式");
  const { mode: _m, focusMinutes: _f, ...legacy } = base;
  ok(validate(legacy), "舊設定檔沒有 mode 仍符合 schema（視為 gaming）");
  for (const f of [0, 25, 45]) ok(validate({ ...base, focusMinutes: f }), "schema 接受專注提醒 " + f + " 分鐘");
  ok(!validate({ ...base, focusMinutes: 30 }), "schema 會拒絕不在 0／25／45 的專注提醒");
  ok(base?.mode === "gaming", "character.json 預設場景為 gaming");
}
ok(schema?.properties?.mode?.default === "gaming", "schema 的 mode 預設為 gaming");
ok(!(schema?.required ?? []).includes("mode"), "schema 的 mode 非必填，舊設定相容");
const gateModes = parsed["shared/gate-rules.json"]?.modes;
ok(gateModes?.gaming?.autoWatchAllowed === true && gateModes?.daily?.autoWatchAllowed === false && gateModes?.life_assist?.autoWatchAllowed === false, "gate-rules.json 記錄 daily／life_assist 不允許自動陪看");
ok(gateModes?.daily?.cameraDefaultOn === false, "gate-rules.json 記錄 daily 預設不開鏡頭");
ok(parsed["shared/gate-rules.json"]?.productVersion === "2.1.0" && parsed["shared/presets.json"]?.productVersion === "2.1.0", "gate-rules.json 與 presets.json 版本為 2.1.0");

console.log(`\nJSON 驗證：${pass} 項通過，${fail} 項失敗（共 ${files.length} 個 JSON 檔）`);
process.exit(fail ? 1 : 0);
