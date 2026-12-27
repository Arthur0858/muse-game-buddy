// 小步陪玩 v2.1.0 Round 10：自動化零隱私外洩防線（納入 bun test 每次必跑）。
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync, statSync } from "fs";
import { join, relative, resolve } from "path";

const ROOT = resolve(import.meta.dir, "..");
const SKIP_DIRS = new Set([".git", "node_modules", "dist", "build", "coverage"]);
const BINARY_EXTS = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif", ".ico", ".wasm", ".onnx"]);

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

// 以組合方式定義規則，避免測試檔自身出現敏感字面值
const FORBIDDEN_RULES: { name: string; re: RegExp }[] = [
  { name: "personal_gmail_or_muse_email", re: /[A-Za-z0-9._%+-]+@(?:gmail\.com|muse\.ai)/i },
  { name: "personal_handle_a", re: new RegExp("s75" + "51", "i") },
  { name: "personal_handle_arthurai", re: new RegExp("arthur" + "ai0325", "i") },
  { name: "real_name_chinese_rom", re: new RegExp("Yuan\\s*Fu|Chan\\s*tsai" + "tsai", "i") },
  { name: "internal_agent_names", re: new RegExp("\\b(?:Or" + "z|Mos" + "es|Kel" + "ly)\\b|" + "阿" + "明") },
  { name: "internal_domain", re: new RegExp("tw" + "vita", "i") },
  { name: "device_serial_seeker", re: new RegExp("SM02" + "G406" + "1953355", "i") },
  { name: "machine_ids", re: new RegExp("3f883" + "cf3|5596" + "bc7b|b618" + "a98e|Arthur" + "NB", "i") },
  { name: "local_machine_paths", re: new RegExp("/Users/" + "mac|/work" + "space/|/home/" + "box|C:\\\\Users\\\\|D:\\\\WSL", "i") },
  { name: "private_ips_or_internal_threads", re: new RegExp("192\\.168\\.|muse\\.ai/thread/|arthur-" + "project-" + "board|gumroad\\.com", "i") },
  { name: "secret_keys", re: /sk-[A-Za-z0-9]{16,}|ghp_[A-Za-z0-9]{20,}|gho_[A-Za-z0-9]{20,}|AIza[0-9A-Za-z_-]{20,}|BEGIN\s+(?:RSA\s+|EC\s+|OPENSSH\s+)?PRIVATE\s+KEY/ },
];

describe("v2.1.0 Round 10：全倉庫零隱私與零機密外洩防線", () => {
  test("公開倉庫內所有檔案均不含個人信箱、裝置序號、本機路徑、內部代稱與金鑰", () => {
    const files = walk(ROOT);
    const hits: string[] = [];
    for (const full of files) {
      const rel = relative(ROOT, full);
            const dot = rel.lastIndexOf(".");
      if (dot >= 0 && BINARY_EXTS.has(rel.slice(dot).toLowerCase())) continue;
      const text = readFileSync(full, "utf8");
      for (const rule of FORBIDDEN_RULES) {
        const m = text.match(rule.re);
        if (m) hits.push(`[${rule.name}] ${rel} -> ${m[0]}`);
      }
    }
    expect(hits).toEqual([]);
  });
});
