// 小步陪玩 v2.1.0：一鍵升級、10 秒體驗、角色卡分享碼、表情鎖定徽章、輕量記憶、省電提示、匿名診斷的五語字典。

import type { UiLocale } from "./i18n";

export type V210Key =
  | "upgradeSectionTitle"
  | "upgradeCheckBtn"
  | "upgradeChecking"
  | "upgradeCopyBtn"
  | "upgradeCopied"
  | "upgradeUpToDate"
  | "upgradeAvailable"
  | "upgradeOfflineFallback"
  | "upgradeHint"
  | "onboardTitle"
  | "onboardDesc"
  | "onboardTryBtn"
  | "onboardDismiss"
  | "shareSectionTitle"
  | "shareCopyBtn"
  | "shareCopied"
  | "shareImportPlaceholder"
  | "shareImportBtn"
  | "shareImportOk"
  | "shareImportErr"
  | "lockBadgeRefEdit"
  | "lockBadgeSpecCache"
  | "lockBadgePromptOnly"
  | "refreshAllExprBtn"
  | "refreshAllExprRunning"
  | "refreshAllExprDone"
  | "refreshSpecCacheBtn"
  | "memorySectionTitle"
  | "memoryGamePlaceholder"
  | "memoryClearBtn"
  | "memoryCleared"
  | "memoryEnabledLabel"
  | "ecoTip"
  | "anonDiagBtn"
  | "anonDiagCopied"
  | "quotaWarn";

const zhTW: Record<V210Key, string> = {
  upgradeSectionTitle: "⬆️ 檢查更新與一鍵升級",
  upgradeCheckBtn: "檢查新版",
  upgradeChecking: "檢查中…",
  upgradeCopyBtn: "一鍵複製原地升級指令",
  upgradeCopied: "已複製升級指令！切回 Muse 聊天室貼上送出即可保留資料原地升級。",
  upgradeUpToDate: "目前已是最新版（v{v}）",
  upgradeAvailable: "發現新版 v{v}！點下方複製原地升級指令",
  upgradeOfflineFallback: "目前環境無法直連 GitHub（已靜默降級），仍可直接複製升級指令。",
  upgradeHint: "複製後切回你的 Meta Muse 助手貼上送出，既有角色卡與頭像會完整保留。",
  onboardTitle: "✨ 10 秒零權限體驗",
  onboardDesc: "不用先開鏡頭或麥克風，點一下看角色立刻回應，也能直接切換 4 種內建性格。",
  onboardTryBtn: "點我試聊一句",
  onboardDismiss: "我知道了",
  shareSectionTitle: "🔗 角色卡精簡分享碼（純文字，不含圖片與個資）",
  shareCopyBtn: "複製分享碼",
  shareCopied: "已複製角色卡分享碼！可直接貼到 X / Discord / Reddit 分享。",
  shareImportPlaceholder: "貼上 XBC1:... 分享碼匯入新角色",
  shareImportBtn: "匯入分享碼",
  shareImportOk: "已從分享碼匯入角色「{name}」！",
  shareImportErr: "分享碼格式不正確或已損壞，請確認完整複製。",
  lockBadgeRefEdit: "🔒 原圖編輯鎖定",
  lockBadgeSpecCache: "🔒 視覺規格書鎖定",
  lockBadgePromptOnly: "🔒 提示詞鎖定",
  refreshAllExprBtn: "🔄 以目前主圖一鍵重刷全部表情",
  refreshAllExprRunning: "正在鎖定原角色重刷表情（{done}/{total}）…",
  refreshAllExprDone: "已用目前主圖重刷完畢！",
  refreshSpecCacheBtn: "清除規格快取重抽",
  memorySectionTitle: "🧠 輕量陪玩記憶（純本機）",
  memoryGamePlaceholder: "目前在玩什麼遊戲？（例如：薩爾達、黑神話）",
  memoryClearBtn: "一鍵清除記憶",
  memoryCleared: "已清除本機陪玩記憶。",
  memoryEnabledLabel: "啟用本機遊戲脈絡記憶",
  ecoTip: "🔋 自動陪看已持續 15 分鐘，已自動放緩偵測頻率以省電。",
  anonDiagBtn: "複製去識別化診斷報告（提 Issue 用）",
  anonDiagCopied: "已複製去識別化診斷報告（不含對話與個資）。",
  quotaWarn: "本機儲存空間接近上限，部分快取已改用暫存模式，不影響目前陪玩。",
};

const zhCN: Record<V210Key, string> = {
  upgradeSectionTitle: "⬆️ 检查更新与一键升级",
  upgradeCheckBtn: "检查新版",
  upgradeChecking: "检查中…",
  upgradeCopyBtn: "一键复制原地升级指令",
  upgradeCopied: "已复制升级指令！切回 Muse 聊天室粘贴发送即可保留数据原地升级。",
  upgradeUpToDate: "当前已是最新版（v{v}）",
  upgradeAvailable: "发现新版 v{v}！点下方复制原地升级指令",
  upgradeOfflineFallback: "当前环境无法直连 GitHub（已静默降级），仍可直接复制升级指令。",
  upgradeHint: "复制后切回你的 Meta Muse 助手粘贴发送，既有角色卡与头像会完整保留。",
  onboardTitle: "✨ 10 秒零权限体验",
  onboardDesc: "不用先开镜头或麦克风，点一下看角色立刻回应，也能直接切换 4 种内置性格。",
  onboardTryBtn: "点我试聊一句",
  onboardDismiss: "我知道了",
  shareSectionTitle: "🔗 角色卡精简分享码（纯文本，不含图片与隐私）",
  shareCopyBtn: "复制分享码",
  shareCopied: "已复制角色卡分享码！可直接贴到 X / Discord / Reddit 分享。",
  shareImportPlaceholder: "粘贴 XBC1:... 分享码导入新角色",
  shareImportBtn: "导入分享码",
  shareImportOk: "已从分享码导入角色“{name}”！",
  shareImportErr: "分享码格式不正确或已损坏，请确认完整复制。",
  lockBadgeRefEdit: "🔒 原图编辑锁定",
  lockBadgeSpecCache: "🔒 视觉规格书锁定",
  lockBadgePromptOnly: "🔒 提示词锁定",
  refreshAllExprBtn: "🔄 用当前主图一键重刷全部表情",
  refreshAllExprRunning: "正在锁定原角色重刷表情（{done}/{total}）…",
  refreshAllExprDone: "已用当前主图重刷完毕！",
  refreshSpecCacheBtn: "清除规格缓存重抽",
  memorySectionTitle: "🧠 轻量陪玩记忆（纯本地）",
  memoryGamePlaceholder: "目前在玩什么游戏？（例如：塞尔达、黑神话）",
  memoryClearBtn: "一键清除记忆",
  memoryCleared: "已清除本地陪玩记忆。",
  memoryEnabledLabel: "启用本地游戏脉络记忆",
  ecoTip: "🔋 自动陪看已持续 15 分钟，已自动放缓检测频率以省电。",
  anonDiagBtn: "复制去标识化诊断报告（提 Issue 用）",
  anonDiagCopied: "已复制去标识化诊断报告（不含对话与隐私）。",
  quotaWarn: "本地存储空间接近上限，部分缓存已改用暂存模式，不影响当前陪玩。",
};

const en: Record<V210Key, string> = {
  upgradeSectionTitle: "⬆️ Updates & One-Click Upgrade",
  upgradeCheckBtn: "Check Updates",
  upgradeChecking: "Checking…",
  upgradeCopyBtn: "Copy In-Place Upgrade Prompt",
  upgradeCopied: "Upgrade prompt copied! Paste it into your Muse chat to upgrade in-place while keeping your cards.",
  upgradeUpToDate: "You are on the latest version (v{v})",
  upgradeAvailable: "New release v{v} available! Copy the upgrade prompt below.",
  upgradeOfflineFallback: "Direct GitHub check unavailable here (silently degraded). You can still copy the upgrade prompt.",
  upgradeHint: "Paste into your Meta Muse assistant to upgrade in-place without losing character cards or avatars.",
  onboardTitle: "✨ 10-Second Instant Try",
  onboardDesc: "No camera or mic needed yet—tap to try a live reaction or preview all 4 built-in personalities.",
  onboardTryBtn: "Try Instant Chat",
  onboardDismiss: "Got it",
  shareSectionTitle: "🔗 Compact Character Share Code (Text-Only, Zero PII)",
  shareCopyBtn: "Copy Share Code",
  shareCopied: "Share code copied! Ready to paste on X, Discord, or Reddit.",
  shareImportPlaceholder: "Paste XBC1:... share code to import",
  shareImportBtn: "Import Code",
  shareImportOk: "Imported character '{name}' from share code!",
  shareImportErr: "Invalid or corrupted share code. Please check you copied the full code.",
  lockBadgeRefEdit: "🔒 Ref-Image Locked",
  lockBadgeSpecCache: "🔒 Visual Spec Locked",
  lockBadgePromptOnly: "🔒 Prompt Locked",
  refreshAllExprBtn: "🔄 Refresh All 5 Expressions from Hero",
  refreshAllExprRunning: "Refreshing locked expressions ({done}/{total})…",
  refreshAllExprDone: "All expressions refreshed from current hero image!",
  refreshSpecCacheBtn: "Reset Spec Cache",
  memorySectionTitle: "🧠 Lightweight Local Memory",
  memoryGamePlaceholder: "What game are you playing? (e.g., Zelda, Elden Ring)",
  memoryClearBtn: "Clear Memory",
  memoryCleared: "Local companion memory cleared.",
  memoryEnabledLabel: "Remember current game & short highlights locally",
  ecoTip: "🔋 Auto-watch has run for 15+ min; scan interval slowed automatically to save battery.",
  anonDiagBtn: "Copy Anonymized Diagnostics (For Issues)",
  anonDiagCopied: "Anonymized diagnostics copied (no chat text or personal info).",
  quotaWarn: "Local storage is nearly full; using temporary fallback without interrupting play.",
};

const ja: Record<V210Key, string> = {
  upgradeSectionTitle: "⬆️ 更新チェック＆ワンクリック更新",
  upgradeCheckBtn: "更新を確認",
  upgradeChecking: "確認中…",
  upgradeCopyBtn: "インプレース更新プロンプトをコピー",
  upgradeCopied: "更新プロンプトをコピーしました！Muse チャットに貼って送信すればデータ保持のまま更新できます。",
  upgradeUpToDate: "最新バージョンです（v{v}）",
  upgradeAvailable: "新バージョン v{v} があります！下のボタンから更新プロンプトをコピーできます。",
  upgradeOfflineFallback: "この環境では GitHub 直接確認が制限されていますが、更新プロンプトのコピーは利用できます。",
  upgradeHint: "Meta Muse アシスタントに貼り付けて送信すると、キャラカードと画像を残したまま更新されます。",
  onboardTitle: "✨ 10秒・権限不要でお試し",
  onboardDesc: "カメラやマイク許可の前に、ワンタップで反応と4つの性格プリセットを体験できます。",
  onboardTryBtn: "ひとこと試す",
  onboardDismiss: "閉じる",
  shareSectionTitle: "🔗 キャラカード共有コード（テキストのみ・個人情報なし）",
  shareCopyBtn: "共有コードをコピー",
  shareCopied: "共有コードをコピーしました！X や Discord にそのまま貼れます。",
  shareImportPlaceholder: "XBC1:... 共有コードを貼り付けて追加",
  shareImportBtn: "コードを取り込む",
  shareImportOk: "共有コードから「{name}」を追加しました！",
  shareImportErr: "共有コードの形式が正しくありません。全文コピーされたか確認してください。",
  lockBadgeRefEdit: "🔒 元画像編集ロック",
  lockBadgeSpecCache: "🔒 視覚仕様書ロック",
  lockBadgePromptOnly: "🔒 プロンプトロック",
  refreshAllExprBtn: "🔄 今の立ち絵で全5表情を一括再生成",
  refreshAllExprRunning: "キャラ固定で全表情を再生成中（{done}/{total}）…",
  refreshAllExprDone: "今の立ち絵で全表情を再生成しました！",
  refreshSpecCacheBtn: "仕様キャッシュをリセット",
  memorySectionTitle: "🧠 軽量ローカル記憶",
  memoryGamePlaceholder: "今プレイ中のゲーム（例：ゼルダ、モンハン）",
  memoryClearBtn: "記憶をクリア",
  memoryCleared: "ローカル記憶をクリアしました。",
  memoryEnabledLabel: "プレイ中のゲームと直近メモを端末内に保持",
  ecoTip: "🔋 自動見守りが15分経過したため、省電力のため間隔を自動調整しました。",
  anonDiagBtn: "匿名診断レポートをコピー（Issue用）",
  anonDiagCopied: "匿名診断レポートをコピーしました（会話や個人情報は含まれません）。",
  quotaWarn: "端末ストレージの空きが少ないため、一時モードで継続しています。",
};

const ko: Record<V210Key, string> = {
  upgradeSectionTitle: "⬆️ 업데이트 확인 및 원클릭 업그레이드",
  upgradeCheckBtn: "업데이트 확인",
  upgradeChecking: "확인 중…",
  upgradeCopyBtn: "제자리 업그레이드 명령 복사",
  upgradeCopied: "업그레이드 명령을 복사했어요! Muse 채팅에 붙여넣으면 데이터를 유지한 채 업그레이드됩니다.",
  upgradeUpToDate: "최신 버전입니다 (v{v})",
  upgradeAvailable: "새 버전 v{v} 출시! 아래에서 업그레이드 명령을 복사하세요.",
  upgradeOfflineFallback: "이 환경에서는 GitHub 직접 확인이 제한되지만 업그레이드 명령 복사는 바로 쓸 수 있어요.",
  upgradeHint: "Meta Muse 어시스턴트에 붙여넣어 보내면 기존 캐릭터 카드와 아바타가 유지됩니다.",
  onboardTitle: "✨ 10초 권한 없이 바로 체험",
  onboardDesc: "카메라나 마이크 권한 전에 한 번 눌러 캐릭터 반응과 4가지 성격을 미리 체험해 보세요.",
  onboardTryBtn: "바로 한마디 해보기",
  onboardDismiss: "닫기",
  shareSectionTitle: "🔗 캐릭터 카드 공유 코드 (텍스트 전용 · 개인정보 없음)",
  shareCopyBtn: "공유 코드 복사",
  shareCopied: "공유 코드를 복사했어요! X / Discord / Reddit에 바로 붙여넣을 수 있어요.",
  shareImportPlaceholder: "XBC1:... 공유 코드 붙여넣기",
  shareImportBtn: "코드 가져오기",
  shareImportOk: "공유 코드에서 '{name}' 캐릭터를 가져왔어요!",
  shareImportErr: "공유 코드 형식이 올바르지 않거나 손상되었어요.",
  lockBadgeRefEdit: "🔒 원본 이미지 락",
  lockBadgeSpecCache: "🔒 시각 사양서 락",
  lockBadgePromptOnly: "🔒 프롬프트 락",
  refreshAllExprBtn: "🔄 현재 대표 이미지로 5개 표정 일괄 재생성",
  refreshAllExprRunning: "캐릭터 고정으로 표정 재생성 중 ({done}/{total})…",
  refreshAllExprDone: "현재 대표 이미지로 모든 표정을 새로 만들었어요!",
  refreshSpecCacheBtn: "사양 캐시 초기화",
  memorySectionTitle: "🧠 가벼운 로컬 기억",
  memoryGamePlaceholder: "지금 플레이 중인 게임 (예: 젤다, 엘든 링)",
  memoryClearBtn: "기억 지우기",
  memoryCleared: "로컬 기억을 지웠어요.",
  memoryEnabledLabel: "현재 게임과 짧은 하이라이트를 기기에 기억",
  ecoTip: "🔋 자동 지켜보기가 15분 이상 실행되어 배터리 절약 모드로 주기를 늦췄어요.",
  anonDiagBtn: "익명 진단 보고서 복사 (Issue용)",
  anonDiagCopied: "익명 진단 보고서를 복사했어요 (대화나 개인정보 없음).",
  quotaWarn: "기기 저장 공간이 부족해 임시 모드로 안전하게 계속 진행합니다.",
};

export const V210_I18N: Record<UiLocale, Record<V210Key, string>> = {
  "zh-TW": zhTW,
  "zh-CN": zhCN,
  en,
  ja,
  ko,
};

export function t210(locale: UiLocale, key: V210Key, vars?: Record<string, string | number>): string {
  const dict = V210_I18N[locale] ?? V210_I18N.en;
  let out = dict[key] ?? V210_I18N.en[key] ?? key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      out = out.replaceAll(`{${k}}`, String(v));
    }
  }
  return out;
}
