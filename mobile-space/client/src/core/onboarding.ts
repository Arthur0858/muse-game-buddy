// 小步陪玩 v2.1.0：首次打開 10 秒「哇！」零權限即刻互動體驗。
//
// 不需先授權鏡頭或麥克風，點一下就能看到角色依個性回應＋切換情緒表情，也能直接預覽 4 種內建角色範本。

import type { PresetId } from "./character";
import type { UiLocale } from "./i18n";
import type { Mood } from "./mood";

export const ONBOARDING_KEY = "xiaobu-buddy-onboarded-v1";

export type QuickDemoTurn = {
  userPrompt: string;
  replyText: string;
  mood: Mood;
};

const DEMO_TURNS: Record<UiLocale, Record<PresetId, QuickDemoTurn>> = {
  "zh-TW": {
    hotblood: {
      userPrompt: "這隻王一直卡關啦！",
      replyText: "別慌別慌！這招前搖很明顯，等牠舉手兩秒直接滾進去反打，這把穩過！",
      mood: "excited",
    },
    gentle: {
      userPrompt: "今天下班好累，想隨便玩一下",
      replyText: "辛苦了～不用拚進度，今天就照你的步調慢慢逛，我陪你聊天就好。",
      mood: "happy",
    },
    snark: {
      userPrompt: "我剛剛又手滑掉下懸崖了…",
      replyText: "哇，這波操作很有藝術感呢。算了，再試一次我幫你看著，這次別再跳海啦。",
      mood: "surprised",
    },
    calm: {
      userPrompt: "這關資源好像不太夠",
      replyText: "先別急著硬推，把補血留給第二階段，左邊高台視野比較安全，我們先拉開距離。",
      mood: "thinking",
    },
  },
  "zh-CN": {
    hotblood: {
      userPrompt: "这个 Boss 一直卡关啦！",
      replyText: "别慌！它抬手前摇很明显，等两秒直接翻滚进去反打，这把稳过！",
      mood: "excited",
    },
    gentle: {
      userPrompt: "今天下班好累，想随便玩一下",
      replyText: "辛苦啦～不用赶进度，今天就按你的节奏慢慢逛，我陪你聊聊天就好。",
      mood: "happy",
    },
    snark: {
      userPrompt: "我刚刚又手滑掉下悬崖了…",
      replyText: "哇，这波操作挺有艺术感的。行吧，再来一次我帮你盯着，别再跳海啦。",
      mood: "surprised",
    },
    calm: {
      userPrompt: "这关资源好像不太够",
      replyText: "先别急着硬冲，回复留到二阶段，左侧高台视野更安全，先拉开距离观察。",
      mood: "thinking",
    },
  },
  en: {
    hotblood: {
      userPrompt: "I keep getting stuck on this boss!",
      replyText: "You've got this! Watch the wind-up—wait half a beat, dodge right in, and punish! This run is yours!",
      mood: "excited",
    },
    gentle: {
      userPrompt: "Long day today, just wanna chill and play.",
      replyText: "You did great today. No rush at all—take it easy and explore at your own pace. I'm right here with you.",
      mood: "happy",
    },
    snark: {
      userPrompt: "Oops, I walked right off the cliff again...",
      replyText: "Truly a masterpiece of gravity testing. Alright, give it another shot—I'll keep an eye out for you.",
      mood: "surprised",
    },
    calm: {
      userPrompt: "Running low on supplies this stage.",
      replyText: "Hold your heals for phase two. The left ridge gives better cover—let's reset spacing first.",
      mood: "thinking",
    },
  },
  ja: {
    hotblood: {
      userPrompt: "このボス全然勝てないよ！",
      replyText: "大丈夫、いける！振りかぶりの隙が大きいから、一拍待って回避から反撃だ！次で決めよう！",
      mood: "excited",
    },
    gentle: {
      userPrompt: "今日は疲れたからまったり遊びたいな",
      replyText: "お疲れさま。無理に進めなくていいよ、マイペースにのんびり行こうね。隣で話してるから。",
      mood: "happy",
    },
    snark: {
      userPrompt: "また操作ミスで崖から落ちた…",
      replyText: "見事なダイブだったね。ほら、もう一回やってみよ？今度はちゃんと見ててあげるから。",
      mood: "surprised",
    },
    calm: {
      userPrompt: "回復アイテムが足りなくなりそう",
      replyText: "温存して第二形態に回そう。左の高台が安全だから、まず距離を取って立て直そう。",
      mood: "thinking",
    },
  },
  ko: {
    hotblood: {
      userPrompt: "이 보스 계속 막히네!",
      replyText: "할 수 있어! 선딜이 크니까 반 박자 기다렸다가 굴러 들어가서 반격해! 이번 판은 무조건 깬다!",
      mood: "excited",
    },
    gentle: {
      userPrompt: "오늘 너무 피곤해서 그냥 천천히 놀고 싶어",
      replyText: "수고 많았어. 무리해서 진행 안 해도 돼, 편한 속도로 천천히 둘러보자. 옆에서 같이 수다 떨어줄게.",
      mood: "happy",
    },
    snark: {
      userPrompt: "방금 또 실수로 절벽에서 떨어졌어…",
      replyText: "아주 예술적인 낙법이었네. 자, 다시 가보자—이번엔 내가 옆에서 잘 봐줄게.",
      mood: "surprised",
    },
    calm: {
      userPrompt: "이번 스테이지 회복템이 부족해 보여",
      replyText: "회복은 2페이즈까지 아껴두자. 왼쪽 언덕이 시야가 안전하니 먼저 거리부터 벌려.",
      mood: "thinking",
    },
  },
};

export function getQuickDemoTurn(locale: UiLocale, presetId: PresetId): QuickDemoTurn {
  const byLocale = DEMO_TURNS[locale] ?? DEMO_TURNS.en;
  return byLocale[presetId] ?? byLocale.hotblood;
}

export function isFirstRun(storage: Pick<Storage, "getItem"> | null | undefined): boolean {
  try {
    return storage?.getItem(ONBOARDING_KEY) !== "1";
  } catch {
    return false;
  }
}

export function markOnboarded(storage: Pick<Storage, "setItem"> | null | undefined): boolean {
  try {
    storage?.setItem(ONBOARDING_KEY, "1");
    return !!storage;
  } catch {
    return false;
  }
}
