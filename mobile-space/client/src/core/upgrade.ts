// 小步陪玩 v2.1.0：半自動一鍵升級（輕量檢查 GitHub 最新版＋五語一鍵複製原地升級指令）。
//
// 設計原則：
// 1. Space 伺服器端無對外網路，真正的原地升級由玩家自己的 Meta Muse 助手拉取公開 GitHub 倉庫並重新部署。
// 2. 前端嘗試輕量 GET GitHub Releases API（4 秒逾時）；若被 WebView CSP 或離線攔截，靜默降級回傳 unavailable，絕不拋錯。
// 3. 一鍵複製原地升級指令 100% 本機可用，明確要求保留既有角色卡、Space blobs 頭像與視覺規格書快取。

import type { UiLocale } from "./i18n";

export const APP_VERSION = "2.1.0";
export const GITHUB_REPO = "Arthur0858/muse-game-buddy";
export const GITHUB_REPO_URL = "https://github.com/Arthur0858/muse-game-buddy";
export const GITHUB_RELEASES_API = "https://api.github.com/repos/Arthur0858/muse-game-buddy/releases/latest";
export const GITHUB_TAGS_API = "https://api.github.com/repos/Arthur0858/muse-game-buddy/tags?per_page=1";
export const RELEASE_CHECK_TIMEOUT_MS = 4000;

export type ReleaseCheckStatus = "up_to_date" | "update_available" | "unavailable";

export type ReleaseCheckResult = {
  status: ReleaseCheckStatus;
  currentVersion: string;
  latestVersion?: string;
  releaseUrl?: string;
  releaseNotes?: string;
};

/** 去掉前導 v 與預發佈後綴，拆出 [major, minor, patch]。 */
export function parseSemver(raw: string): [number, number, number] | null {
  const m = String(raw || "").trim().match(/^v?([0-9]+)[.]([0-9]+)[.]([0-9]+)/i);
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

/** 回傳 > 0 表示 a > b，0 表示相等，< 0 表示 a < b。無法解析回 0。 */
export function compareSemver(a: string, b: string): number {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) return 0;
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] - pb[i];
  }
  return 0;
}

/** 產生五語標準原地升級指令，讓玩家直接貼給自己的 Meta Muse 助手。 */
export function buildInPlaceUpgradePrompt(
  locale: UiLocale,
  currentVersion: string = APP_VERSION,
  targetVersion?: string,
): string {
  const target = targetVersion ? targetVersion.replace(/^v/i, "") : "latest";
  const targetLabel = target === "latest" ? "latest" : `v${target}`;

  if (locale === "zh-TW") {
    return [
      `請幫我把這個「小步陪玩」手機版 Space 原地升級到 GitHub（${GITHUB_REPO_URL}）的 ${targetLabel === "latest" ? "最新版本" : targetLabel}（目前版本 v${currentVersion}）：`,
      `1. 拉取 ${GITHUB_REPO} 最新 main 與 release 程式碼，原地更新目前的 Space（不要新建另一個 Space）。`,
      `2. 務必完整保留我既有的角色卡資料（localStorage xiaobu-buddy-cards-v1）、IndexedDB 圖片、Space blobs 頭像與表情圖，以及表情鎖定的視覺規格書快取。`,
      `3. 保留原生生圖（generate_character_avatar）與參考圖／視覺規格書角色鎖定接線。`,
      `4. 升級完成後請驗證 ping 回傳最新 version，並告訴我已升級到哪一版。`,
    ].join("\n");
  }
  if (locale === "zh-CN") {
    return [
      `请帮我把这个“小步陪玩”手机版 Space 原地升级到 GitHub（${GITHUB_REPO_URL}）的${targetLabel === "latest" ? "最新版本" : targetLabel}（当前版本 v${currentVersion}）：`,
      `1. 拉取 ${GITHUB_REPO} 最新 main 与 release 代码，原地更新当前的 Space（不要新建另一个 Space）。`,
      `2. 务必完整保留我既有的角色卡数据（localStorage xiaobu-buddy-cards-v1）、IndexedDB 图片、Space blobs 头像与表情图，以及表情锁定的视觉规格书缓存。`,
      `3. 保留原生生图（generate_character_avatar）与参考图／视觉规格书角色锁定接线。`,
      `4. 升级完成后请验证 ping 返回最新 version，并告诉我已升级到哪一版。`,
    ].join("\n");
  }
  if (locale === "ja") {
    return [
      `この「小步陪玩 (Xiaobu Game Buddy)」モバイル Space を GitHub（${GITHUB_REPO_URL}）の${targetLabel === "latest" ? "最新バージョン" : targetLabel}へインプレース更新してください（現在 v${currentVersion}）：`,
      `1. ${GITHUB_REPO} の最新 main / release コードを取得し、新しい Space を作らず既存 Space をそのまま更新してください。`,
      `2. 既存のキャラカード（localStorage xiaobu-buddy-cards-v1）、IndexedDB 画像、Space blobs の立ち絵・表情画像、および視覚仕様書キャッシュを必ず保持してください。`,
      `3. ネイティブ画像生成（generate_character_avatar）とキャラ固定ロックの接続を維持してください。`,
      `4. 更新後、ping が最新 version を返すことを確認して報告してください。`,
    ].join("\n");
  }
  if (locale === "ko") {
    return [
      `이 "샤오부 게임 버디 (Xiaobu Game Buddy)" 모바일 Space를 GitHub(${GITHUB_REPO_URL})의 ${targetLabel === "latest" ? "최신 버전" : targetLabel}(현재 v${currentVersion})으로 제자리 업그레이드해 주세요:`,
      `1. ${GITHUB_REPO}의 최신 main / release 코드를 가져와 새 Space를 만들지 말고 기존 Space를 그대로 업데이트해 주세요.`,
      `2. 기존 캐릭터 카드(localStorage xiaobu-buddy-cards-v1), IndexedDB 이미지, Space blobs 아바타/표정 이미지, 시각 사양서 캐시를 반드시 보존해 주세요.`,
      `3. 네이티브 이미지 생성(generate_character_avatar)과 캐릭터 고정 락 연결을 유지해 주세요.`,
      `4. 업그레이드 완료 후 ping이 최신 version을 반환하는지 확인해 알려 주세요.`,
    ].join("\n");
  }
  // English default
  return [
    `Please upgrade my existing "Xiaobu Game Buddy" mobile Space in-place to the ${targetLabel === "latest" ? "latest release" : targetLabel} from GitHub (${GITHUB_REPO_URL}, currently v${currentVersion}):`,
    `1. Pull the latest main/release code from ${GITHUB_REPO} and update this Space in-place (do not create a new Space).`,
    `2. Preserve all existing character cards (localStorage xiaobu-buddy-cards-v1), IndexedDB images, Space blobs avatars/expressions, and the visual spec cache.`,
    `3. Keep native image generation (generate_character_avatar) and character identity lock wired.`,
    `4. After deploying, verify ping returns the latest version and let me know.`,
  ].join("\n");
}

type FetchLike = (url: string, init?: { signal?: AbortSignal; headers?: Record<string, string> }) => Promise<{
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
}>;

/**
 * 輕量檢查 GitHub 最新 release（無 release 時退回檢查最新 tag）。
 * 若 WebView CSP 擋住、網路離線或逾時，一律靜默降級回傳 status: "unavailable"，不拋出任何例外。
 */
export async function checkLatestRelease(
  currentVersion: string = APP_VERSION,
  opts?: { fetchFn?: FetchLike; timeoutMs?: number },
): Promise<ReleaseCheckResult> {
  const fetchFn: FetchLike | undefined = opts?.fetchFn ?? (typeof fetch === "function" ? (fetch as unknown as FetchLike) : undefined);
  if (!fetchFn) return { status: "unavailable", currentVersion };

  const timeoutMs = Math.max(500, Math.min(10_000, opts?.timeoutMs ?? RELEASE_CHECK_TIMEOUT_MS));

  const tryFetchJson = async (url: string): Promise<unknown | null> => {
    const ac = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = ac ? setTimeout(() => { try { ac.abort(); } catch { /* ignore */ } }, timeoutMs) : null;
    try {
      const res = await fetchFn(url, {
        signal: ac?.signal,
        headers: { Accept: "application/vnd.github+json" },
      });
      if (!res || !res.ok) return null;
      return await res.json();
    } catch {
      return null;
    } finally {
      if (timer) clearTimeout(timer);
    }
  };

  try {
    const rel = await tryFetchJson(GITHUB_RELEASES_API);
    if (rel && typeof rel === "object" && typeof (rel as { tag_name?: unknown }).tag_name === "string") {
      const r = rel as { tag_name: string; html_url?: string; body?: string };
      const latest = r.tag_name.replace(/^v/i, "").trim();
      const cmp = compareSemver(latest, currentVersion);
      return {
        status: cmp > 0 ? "update_available" : "up_to_date",
        currentVersion,
        latestVersion: latest,
        releaseUrl: typeof r.html_url === "string" ? r.html_url : `${GITHUB_REPO_URL}/releases`,
        releaseNotes: typeof r.body === "string" ? r.body.trim().slice(0, 220) : undefined,
      };
    }
    const tags = await tryFetchJson(GITHUB_TAGS_API);
    if (Array.isArray(tags) && tags.length > 0 && typeof (tags[0] as { name?: unknown })?.name === "string") {
      const latest = String((tags[0] as { name: string }).name).replace(/^v/i, "").trim();
      const cmp = compareSemver(latest, currentVersion);
      return {
        status: cmp > 0 ? "update_available" : "up_to_date",
        currentVersion,
        latestVersion: latest,
        releaseUrl: `${GITHUB_REPO_URL}/releases/tag/v${latest}`,
      };
    }
  } catch {
    // 靜默降級
  }
  return { status: "unavailable", currentVersion };
}
