// 小步陪玩 v1.2.0 樣式：深暖色／日系米灰極簡，單手拇指操作；含三段式場景切換列與專注提醒。
export const STYLE = `
.gb-root{--bg:#2b2622;--panel:#36302b;--card:#3d3630;--line:#4d443c;--ink:#f1e9dc;--sub:#b9ad9e;--accent:#c8a27a;--accent-ink:#2b2622;
  --glow:#e7c9a0;--warn:#e0b96a;--fail:#e08a7c;--ok:#9cc3a8;
  min-height:100vh;box-sizing:border-box;padding:14px 14px calc(18px + env(safe-area-inset-bottom));
  background:var(--bg);color:var(--ink);font-family:-apple-system,"PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif;
  max-width:560px;margin:0 auto;display:flex;flex-direction:column}
.gb-root *{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
.gb-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:14px}
.gb-title{display:flex;align-items:center;gap:10px}
.gb-head h1{font-size:22px;font-weight:600;letter-spacing:.08em;margin:0}
.gb-state{font-size:12px;color:var(--sub);letter-spacing:.06em}
.gb-light{width:14px;height:14px;border-radius:50%;background:var(--accent);opacity:.55;will-change:transform,opacity;animation:gb-light-pulse 4.2s ease-in-out infinite}
.gb-light-listening{background:#d9c7a6;animation-duration:1.4s}
.gb-light-looking{background:#a9c3b0;animation-duration:1.8s}
.gb-light-thinking{background:#c8b39a;animation-duration:2.2s}
.gb-light-speaking{background:var(--glow);animation-duration:1.1s}
@keyframes gb-light-pulse{0%,100%{opacity:.38;transform:scale(.9)}50%{opacity:1;transform:scale(1.12)}}
@media (prefers-reduced-motion:reduce){.gb-light{animation:none;opacity:.8}}
.gb-icon-btn{min-height:40px;padding:6px 14px;border-radius:999px;border:1px solid var(--line);background:transparent;color:var(--ink);font-size:14px}
.gb-avatar-card{display:flex;align-items:center;gap:14px;background:var(--panel);border:1px solid var(--line);border-radius:20px;padding:12px;margin-bottom:12px}
.gb-avatar-card img{width:84px;height:84px;object-fit:cover;border-radius:16px}
.gb-avatar-card p{margin:4px 0 0;color:var(--sub);font-size:13px}
.gb-subtitle{flex:1;background:var(--panel);border:1px solid var(--line);border-radius:22px;padding:18px 18px;margin-bottom:12px;min-height:120px;display:flex;flex-direction:column;justify-content:center}
.gb-subtitle p{margin:0;font-size:20px;line-height:1.65;letter-spacing:.02em}
.gb-subtitle small{display:block;margin-top:8px;color:var(--sub);font-size:12px;line-height:1.5}
.gb-notice{color:var(--warn)!important}
.gb-meter{position:relative;height:26px;border-radius:999px;background:var(--card);overflow:hidden;margin-bottom:10px;border:1px solid var(--line)}
.gb-meter div{height:100%;background:var(--accent);opacity:.7;transition:width .08s linear}
.gb-meter span{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:12px;color:var(--ink)}
.gb-preview{border-radius:16px;overflow:hidden;background:#1c1917;aspect-ratio:4/3;margin-bottom:12px}
.gb-preview-min{position:absolute;width:2px;height:2px;opacity:.01;overflow:hidden;pointer-events:none}
.gb-preview video{width:100%;height:100%;object-fit:cover;display:block}
.gb-type{display:flex;gap:8px;margin-bottom:12px}
.gb-input{flex:1;min-height:48px;border:1px solid var(--line);border-radius:14px;padding:0 12px;font-size:16px;background:#2f2a26;color:var(--ink);width:100%}
.gb-input::placeholder{color:#8f8478}
.gb-btn{flex:1;min-height:48px;border:1px solid var(--line);border-radius:14px;background:var(--card);color:var(--ink);font-size:15px;padding:8px 12px;cursor:pointer}
.gb-btn:disabled{opacity:.45}
.gb-send{flex:none;min-width:76px}
.gb-primary{background:var(--accent);border-color:var(--accent);color:var(--accent-ink)}
.gb-big{width:100%;min-height:56px;font-size:17px;margin-bottom:10px}
.gb-small-btn{flex:none;min-height:38px;font-size:13px;padding:6px 12px}
.gb-thumb{display:grid;grid-template-columns:1.25fr 1fr 1fr;gap:10px;margin-top:auto}
.gb-thumb-btn{min-height:84px;border-radius:22px;border:1px solid var(--line);background:var(--card);color:var(--ink);font-size:17px;font-weight:600;
  display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;touch-action:none;user-select:none;-webkit-user-select:none;cursor:pointer}
.gb-thumb-btn small{font-size:11px;font-weight:400;color:var(--sub)}
.gb-thumb-main{background:var(--accent);border-color:var(--accent);color:var(--accent-ink)}
.gb-thumb-main small{color:#4a3b2c}
.gb-holding{transform:scale(.97);filter:brightness(1.12);outline:3px solid var(--glow)}
.gb-on{border-color:var(--ok);box-shadow:inset 0 0 0 1px var(--ok)}
.gb-tip{font-size:12px;color:var(--sub);margin:8px 2px 4px;text-align:center}
.gb-log{margin:6px 0 0;padding-left:18px;font-size:12px;color:var(--sub)}
.gb-advanced{margin-top:14px;border-top:1px solid var(--line);padding-top:10px}
.gb-advanced summary{cursor:pointer;color:var(--sub);font-size:14px;padding:6px 0}
.gb-small{font-size:13px;color:var(--sub);margin:6px 0;line-height:1.5;word-break:break-word}
.gb-check{border-top:1px solid var(--line);padding:10px 0}
.gb-check-head{display:flex;justify-content:space-between;align-items:center;font-size:15px}
.gb-badge{font-size:12px;padding:3px 10px;border-radius:999px;border:1px solid var(--line);color:var(--sub)}
.gb-pass{background:#33443a;color:var(--ok);border-color:#46604f}
.gb-warn{background:#4a402c;color:var(--warn);border-color:#665737}
.gb-fail{background:#4a312d;color:var(--fail);border-color:#68423c}
.gb-running{background:#343b45;color:#a9bdd6}
.gb-file{display:flex;align-items:center;justify-content:center;margin:8px 0;position:relative}
.gb-file input{position:absolute;inset:0;opacity:0;cursor:pointer}
.gb-shot{width:100%;border-radius:12px;margin-top:10px;border:1px solid var(--line)}
.gb-report{width:100%;min-height:160px;margin-top:10px;border:1px solid var(--line);border-radius:12px;padding:10px;font-size:13px;background:#2f2a26;color:var(--ink)}
.gb-row{display:flex;gap:10px}
.gb-drawer-mask{position:fixed;inset:0;background:rgba(0,0,0,.45);display:flex;justify-content:flex-end;z-index:20}
.gb-drawer{width:min(92vw,420px);height:100%;overflow:auto;background:var(--panel);padding:16px 16px calc(20px + env(safe-area-inset-bottom));border-left:1px solid var(--line)}
.gb-drawer-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:12px}
.gb-drawer h2{font-size:17px;margin:0}
.gb-field{display:flex;flex-direction:column;gap:6px;font-size:14px;color:var(--sub);margin-bottom:16px}
.gb-presets{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.gb-avatar-preview{width:96px;height:96px;object-fit:cover;border-radius:16px;border:1px solid var(--line)}
.gb-field input[type=range]{width:100%;accent-color:var(--accent)}

/* v1.2.0 三段式場景切換 */
.gb-modes{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;padding:4px;border-radius:18px;background:var(--panel);border:1px solid var(--line);margin-bottom:6px;max-width:100%}
.gb-mode-btn{min-width:0;min-height:56px;border-radius:14px;border:1px solid transparent;background:transparent;color:var(--sub);
  display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;padding:6px 2px;cursor:pointer;font-size:14px;line-height:1.25}
.gb-mode-btn small{font-size:10px;opacity:.8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
.gb-mode-icon{font-size:17px;line-height:1.1}
.gb-mode-label{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
.gb-mode-on{background:var(--accent);border-color:var(--accent);color:var(--accent-ink)}
.gb-mode-hint{margin:0 2px 10px;font-size:12px;color:var(--sub);text-align:center}
.gb-focus{display:flex;flex-wrap:wrap;align-items:center;gap:8px;background:var(--panel);border:1px solid var(--line);border-radius:16px;padding:8px 10px;margin-bottom:10px}
.gb-focus-title{font-size:13px;color:var(--sub)}
.gb-focus-opts{display:flex;gap:6px;flex-wrap:wrap}
.gb-chip{min-height:36px;padding:4px 12px;border-radius:999px;border:1px solid var(--line);background:var(--card);color:var(--ink);font-size:13px;cursor:pointer}
.gb-chip-on{background:var(--accent);border-color:var(--accent);color:var(--accent-ink)}
.gb-chip-small{min-height:28px;margin-left:8px;padding:2px 10px;font-size:12px}
.gb-focus-left{font-size:12px;color:var(--sub);margin-left:auto}
.gb-presets-3{grid-template-columns:repeat(3,minmax(0,1fr))}
.gb-presets-3 .gb-btn{font-size:13px;padding:6px 4px}
@media (max-width:360px){.gb-mode-btn{font-size:13px}.gb-thumb-btn{font-size:15px}}

/* v1.3.0 路線 A */
.gb-hud{display:flex;flex-direction:column;align-items:center;gap:10px;padding:8px 4px 4px}
.gb-hud-avatar{width:148px;height:148px;border-radius:50%;border:4px solid #d9cfc2;background:#fff;padding:0;overflow:hidden;display:flex;align-items:center;justify-content:center;box-shadow:0 6px 18px rgba(80,60,40,.12);transition:box-shadow .25s,border-color .25s}
.gb-hud-avatar img{width:100%;height:100%;object-fit:cover;display:block}
.gb-hud-initial{font-size:56px;color:#8a6f55}
.gb-hud-name{display:flex;gap:8px;align-items:baseline}
.gb-bubble{position:relative;width:100%;box-sizing:border-box;background:#fff;border:1px solid #eadfce;border-radius:18px;padding:12px 14px;min-height:64px;box-shadow:0 2px 8px rgba(80,60,40,.06)}
.gb-bubble p{margin:0;font-size:18px;line-height:1.55}
.gb-bubble small{display:block;margin-top:6px;color:var(--sub)}
.gb-hf-status{font-variant-numeric:tabular-nums}
.gb-hud-actions{display:grid;grid-template-columns:1.3fr 1fr;gap:10px;width:100%}
.gb-full-hf{grid-template-columns:1fr;margin-top:8px}
.gb-hud-btn{min-height:72px;border-radius:18px;border:1px solid #e2d5c3;background:#fff;font-size:18px;font-weight:600;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;padding:8px}
.gb-hud-btn small{font-weight:400;font-size:12px;color:var(--sub)}
.gb-hud-main{background:#f3e7d6}
.gb-hud-btn.gb-on{background:#dcefdc;border-color:#9cc79c}
.gb-hud-btn:disabled{opacity:.55}
.gb-hf-meter{width:100%;height:6px}
.gb-wait{display:flex;align-items:center;gap:10px;margin-top:8px;padding:6px 8px;border-radius:12px;background:#f7f1e8}
.gb-wait-full{margin-top:8px}
.gb-wait-thumb{width:56px;height:56px;object-fit:cover;border-radius:8px;border:1px solid #e2d5c3}
.gb-wait-text{font-size:14px;font-variant-numeric:tabular-nums}
/* v1.3.1：迷你預覽改排在版面流內（靠右），不再固定浮在右下角蓋住輸入列與「送出」 */
.gb-preview-mini{position:relative;align-self:flex-end;width:112px;height:150px;margin:6px 0 10px;border-radius:12px;overflow:hidden;border:2px solid #fff;box-shadow:0 4px 14px rgba(0,0,0,.25);background:#000}
.gb-preview-mini video{width:100%;height:100%;object-fit:cover}
/* v1.3.1：深底白字＋清楚邊框，提高對比 */
.gb-mini-fold{position:absolute;left:4px;top:4px;font-size:12px;font-weight:600;line-height:1.3;padding:4px 8px;border-radius:8px;border:1px solid rgba(255,255,255,.9);background:rgba(20,16,12,.82);color:#fff;text-shadow:0 1px 1px rgba(0,0,0,.6)}
.gb-mini-show{align-self:flex-end;margin:4px 0}
.gb-more .gb-modes{margin-top:4px}
.gb-more-actions{margin:8px 0}
.gb-diag-lines{white-space:pre-wrap;font-size:12px}
.gb-checkline{display:flex;align-items:center;gap:8px;font-weight:400}
.gb-expr-grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px}
.gb-expr{display:flex;flex-direction:column;align-items:center;gap:4px;font-size:12px}
.gb-expr img,.gb-expr-empty{width:48px;height:48px;border-radius:50%;object-fit:cover;background:#f3ece2;display:flex;align-items:center;justify-content:center}
.gb-small-btn{font-size:12px;padding:4px 6px}
@keyframes gb-breathe{0%,100%{transform:scale(1)}50%{transform:scale(1.035)}}
@keyframes gb-talk{0%,100%{transform:scale(1)}25%{transform:scale(1.05)}50%{transform:scale(.985)}75%{transform:scale(1.04)}}
@keyframes gb-think{0%,100%{transform:rotate(-2deg) translateY(0)}50%{transform:rotate(2deg) translateY(-3px)}}
.gb-anim-idle,.gb-avatar-card.gb-anim-idle img{animation:gb-breathe 3.6s ease-in-out infinite}
.gb-anim-speaking,.gb-avatar-card.gb-anim-speaking img{animation:gb-talk .55s ease-in-out infinite}
.gb-anim-thinking,.gb-avatar-card.gb-anim-thinking img{animation:gb-think 1.6s ease-in-out infinite}
.gb-mood-happy{border-color:#f2c14e;box-shadow:0 0 0 6px rgba(242,193,78,.28)}
.gb-mood-excited{border-color:#f28b4e;box-shadow:0 0 0 7px rgba(242,139,78,.32)}
.gb-mood-thinking{border-color:#8aa7d8;box-shadow:0 0 0 6px rgba(138,167,216,.3)}
.gb-mood-surprised{border-color:#c58ad8;box-shadow:0 0 0 7px rgba(197,138,216,.3)}
.gb-mood-calm{border-color:#8fc7b0;box-shadow:0 0 0 6px rgba(143,199,176,.28)}
.gb-avatar-card.gb-mood-happy img{box-shadow:0 0 0 5px rgba(242,193,78,.35)}
.gb-avatar-card.gb-mood-excited img{box-shadow:0 0 0 5px rgba(242,139,78,.35)}
.gb-avatar-card.gb-mood-thinking img{box-shadow:0 0 0 5px rgba(138,167,216,.35)}
.gb-avatar-card.gb-mood-surprised img{box-shadow:0 0 0 5px rgba(197,138,216,.35)}
.gb-avatar-card.gb-mood-calm img{box-shadow:0 0 0 5px rgba(143,199,176,.35)}
@media (prefers-reduced-motion:reduce){.gb-anim-idle,.gb-anim-speaking,.gb-anim-thinking,.gb-avatar-card img{animation:none!important}}

/* v1.4.0：角色卡、生圖狀態與語系快速篩選 */
.gb-card-list{display:flex;gap:8px;overflow-x:auto;padding:4px 0 6px;-webkit-overflow-scrolling:touch}
.gb-card-chip{flex:0 0 auto;display:flex;flex-direction:column;align-items:center;gap:4px;min-width:68px;max-width:96px;padding:6px;border-radius:12px;border:1px solid var(--line);background:var(--card);color:var(--ink);font-size:13px}
.gb-card-chip.gb-primary{border-color:var(--accent);box-shadow:0 0 0 2px rgba(200,162,122,.45)}
.gb-card-chip img,.gb-card-initial{width:48px;height:48px;border-radius:50%;object-fit:cover;background:#f3ece2;color:#2b2622;display:flex;align-items:center;justify-content:center;font-weight:700}
.gb-card-chip span:last-child{max-width:88px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gb-card-actions{flex-wrap:wrap}
.gb-card-json{min-height:96px;font-family:ui-monospace,monospace;font-size:12px;width:100%;box-sizing:border-box}
.gb-card-persona{min-height:72px;width:100%;box-sizing:border-box}
.gb-card-import summary{cursor:pointer;padding:6px 0}
.gb-voice-filters{flex-wrap:wrap}
.gb-gen-status{color:var(--warn)}
.gb-gen-ok{color:var(--ok)}
.gb-gen-error{color:var(--fail)}
.gb-expr-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
@media (min-width:420px){.gb-expr-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}

/* v2.0.0：WebView 效能優化（抽屜開啟或分頁隱藏時暫停背景 120Hz 無限動畫） */
.gb-paused-anim .gb-light,.gb-paused-anim .gb-anim-idle,.gb-paused-anim .gb-anim-speaking,.gb-paused-anim .gb-anim-thinking,.gb-paused-anim .gb-avatar-card img{animation-play-state:paused!important}

/* v2.0.0：設定抽屜 3 分頁 */
.gb-tabs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin-bottom:12px}
.gb-tab{min-height:42px;border-radius:12px;border:1px solid var(--line);background:var(--card);color:var(--sub);font-size:14px;font-weight:600;padding:6px 8px;cursor:pointer}
.gb-tab-on{background:var(--accent);border-color:var(--accent);color:var(--accent-ink)}

/* v2.0.0：遊戲類型膠囊、首開快速體驗膠囊、離線橫幅與範本列 */
.gb-genre-row,.gb-quick-pills,.gb-tpl-row{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px}
.gb-pill{min-height:36px;padding:6px 12px;border-radius:999px;border:1px solid var(--line);background:var(--card);color:var(--ink);font-size:13px;cursor:pointer}
.gb-pill-on{background:var(--accent);border-color:var(--accent);color:var(--accent-ink);font-weight:600}
.gb-offline-bar{background:#5a2f2a;color:#ffe6e0;border:1px solid #e08a7c;border-radius:12px;padding:8px 12px;font-size:13px;margin-bottom:10px;text-align:center}
.gb-warn-badge{background:rgba(224,185,106,.16);color:var(--warn);border:1px solid rgba(224,185,106,.45);border-radius:10px;padding:6px 10px;font-size:12px;margin:6px 0}
.gb-expr-card{display:flex;flex-direction:column;align-items:center;gap:6px;padding:8px;border-radius:12px;border:1px solid var(--line);background:var(--card)}
.gb-expr-card img{width:64px;height:64px;border-radius:10px;object-fit:cover}
.gb-expr-btns{display:flex;gap:4px;flex-wrap:wrap;justify-content:center;width:100%}
.gb-expr-btns .gb-small-btn{min-height:32px;padding:4px 8px;font-size:12px}
.gb-retry-row{display:flex;gap:8px;align-items:center;margin-top:8px;flex-wrap:wrap}
.gb-hud-avatar img,.gb-avatar-card img{transition:opacity .2s ease}
`;
