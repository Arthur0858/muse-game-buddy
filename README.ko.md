# 小步陪玩 (Xiaobu Game Buddy) `v2.1.0`

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Version](https://img.shields.io/badge/version-v2.1.0-brightgreen.svg)](CHANGELOG.md)

<p align="center">
  <a href="README.md">English</a> | <a href="README.zh-TW.md">繁體中文</a> | <a href="README.zh-CN.md">简体中文</a> | <a href="README.ja.md">日本語</a> | <strong>한국어</strong>
</p>

**완전 무료, API 키 불필요, 5개 언어 자동 전환을 지원하는 Meta Muse 모바일 AI 게임·일상 음성 동반자.**

---

## 30초 설치

1. 휴대폰(Android 또는 iOS)에서 **Meta Muse**를 엽니다.
2. [`MUSE-ONE-PASTE-PROMPT.md`](MUSE-ONE-PASTE-PROMPT.md)의 프롬프트를 복사해 Meta Muse 어시스턴트에게 보냅니다.
3. Space 생성이 끝나면 **小步陪玩**을 열면 됩니다. API 키, PC 서버, 월 요금이 필요 없습니다.

> **이미 이전 버전을 설치했다면** **설정 → 陪玩 → ⬆️ 업데이트 확인 및 원클릭 업그레이드**를 열고 **제자리 업그레이드 명령 복사**를 누른 뒤 Muse 채팅에 붙여넣어 보내세요. 캐릭터 카드, 아바타, 표정 이미지는 그대로 유지됩니다.

---

## `v2.1.0` 새로운 기능

- **⬆️ 반자동 원클릭 업그레이드**: GitHub Releases를 가볍게 확인합니다(4초 제한. WebView가 막거나 오프라인이면 오류 없이 건너뜀). 5개 언어의 제자리 업그레이드 명령을 한 번에 복사할 수 있습니다.
- **✨ 10초 권한 없이 체험**: 처음 열었을 때 카메라나 마이크를 허용하기 전에도 캐릭터 반응을 볼 수 있습니다.
- **🔗 캐릭터 카드 공유 코드 (`XBC1:...`)**: 성격과 음성 설정을 짧은 텍스트로 만들어 X, Discord, Reddit에 붙일 수 있습니다. 이미지나 개인정보는 포함하지 않습니다. 내장 템플릿 4종도 5개 언어로 제공됩니다.
- **🔒 표정 캐릭터 고정**: 고정 방식(원본 이미지 편집 / 시각 사양서)을 배지로 보여 주고, **현재 대표 이미지로 5개 표정 일괄 재생성**과 **사양 캐시 초기화**를 제공합니다.
- **🧠 가벼운 로컬 기억**: 지금 하는 게임 이름과 짧은 하이라이트를 기기에 남길 수 있습니다. 글자 수 제한이 있고 한 번에 지울 수 있습니다.
- **🔊 음성 언어 연동과 절전**: 카드에서 목소리를 직접 고정하지 않았다면 UI 언어를 바꿀 때 맞는 기기 음성을 고릅니다. 자동 지켜보기가 15분을 넘으면 감지 간격을 늦추고, 연속 탭으로 같은 요청이 여러 번 나가지 않게 합니다.
- **🛡️ 자동 개인정보 검사**: `bun test`가 저장소 전체를 검사해 개인 이메일, 기기 일련번호, 로컬 경로, 토큰 형태의 문자열이 없는지 확인합니다.

---

## 주요 기능

| 기능 | 설명 |
| --- | --- |
| **5개 언어 자동 전환** | `繁體中文` / `简体中文` / `English` / `日本語` / `한국어`. `navigator.languages`를 읽어 메인 화면과 서랍을 바로 바꿉니다. |
| **3가지 동반 모드** | 🎮 **게임 동반**(후면 카메라로 화면을 봄, 장르별 리듬 5종) · 💬 **일상 수다**(카메라 끔, 텍스트나 음성으로 빠르게 대화) · ☕ **생활 도우미**(요청할 때만 화면을 봄, 25/45분 집중 알림 선택 가능). |
| **캐릭터 카드와 AI 아바타** | 최대 20장의 카드, Muse Space 기본 이미지 생성을 `blobs`에 저장, 원래 캐릭터를 고정한 5가지 표정, `XBC1:` 공유 코드. |
| **한 손 HUD** | 엄지로 누르기 쉬운 간단한 화면, 탭해서 읽기 중단, 핸즈프리 모드. |
| **기기 우선 개인정보 보호** | 카드, 이미지, 기억은 기기와 자신의 Meta Muse Space에만 남습니다. 분석 추적은 없습니다. |

---

## 구조

```text
┌────────────────────────────────────────────────────────────────┐
│  Mobile Meta Muse Space (Android / iOS WebView)                │
│                                                                │
│  ┌──────────────────────┐   ┌───────────────────────────────┐  │
│  │ Client (React + TS)  │   │ Local Storage (100% On-Device)│  │
│  │ - 5-Lang i18n HUD    │◄─►│ - localStorage (cards/memory) │  │
│  │ - Grayscale Gate     │   │ - IndexedDB (uploaded images) │  │
│  │ - Web Speech TTS     │   │ - Zero external telemetry     │  │
│  │ - XBC1 Share Codes   │   └───────────────────────────────┘  │
│  └──────────┬───────────┘                                      │
│             │ Same-Origin Space Actions                        │
│  ┌──────────▼───────────┐   ┌───────────────────────────────┐  │
│  │ Server Actions (TS)  │◄─►│ Meta Muse Native Runtime      │  │
│  │ - sendBuddyTurn      │   │ - Multimodal Vision / LLM     │  │
│  │ - generate_avatar    │   │ - Native Image Gen → blobs    │  │
│  │ - Visual Spec Cache  │   │ - Zero API Key Needed         │  │
│  └──────────────────────┘   └───────────────────────────────┘  │
└────────────────────────────────────────────────────────────────┘
```

---

## 개인정보 약속

- API 키가 필요 없고 저장하지도 않습니다.
- 텔레메트리, 분석, 충돌 보고서를 보내지 않습니다.
- 캐릭터 카드, 설정, 가벼운 기억은 기기의 `localStorage` / `IndexedDB`에, 생성된 이미지는 자신의 Space `blobs`에 저장됩니다.
- 선택적인 업데이트 확인은 GitHub 공개 Releases API를 읽기만 하며 사용자 데이터를 보내지 않습니다. 차단되면 조용히 건너뜁니다.
- 공유 코드에는 텍스트 설정(이름, 성격, 인사말, 외형 프롬프트, 말하기 속도와 음높이)만 들어갑니다. 이미지, 기기 음성 ID, 개인정보는 포함되지 않습니다.
- 보안 정책은 [`SECURITY.md`](SECURITY.md)를 참고하세요.

---

## 자주 묻는 질문

- **OpenAI, Gemini, ElevenLabs API 키가 필요한가요?**  
  아니요. Meta Muse Space의 기본 기능과 기기에 내장된 음성 합성을 사용합니다.
- **내 데이터는 어디에 저장되나요?**  
  기기(`localStorage` / `IndexedDB`)와 비공개 Meta Muse Space `blobs`에 저장됩니다. 이 프로젝트는 데이터를 제3자 서버로 올리지 않습니다.
- **업그레이드하면 캐릭터 카드나 아바타가 지워지나요?**  
  **설정 → 陪玩**의 **제자리 업그레이드 명령 복사**를 사용하면 지워지지 않습니다. 이 명령은 Muse 어시스턴트에게 기존 Space를 그 자리에서 업데이트하고 `xiaobu-buddy-cards-v1`, IndexedDB 이미지, `blobs`를 유지하라고 안내합니다.
- **사적인 내용을 올리지 않고 문제를 신고하려면?**  
  **더보기 → 고급 진단 → 익명 진단 보고서 복사**를 열고 [GitHub Issue](https://github.com/Arthur0858/muse-game-buddy/issues)에 붙여 넣으세요. 대화 내용, 캐릭터 이름, URL, 개인정보는 포함되지 않습니다.

---

## 더 알아보기

- [사용 예시](docs/USAGE-EXAMPLES.md)(영어): 게임 동반, 일상 대화, 생활 지원, 캐릭터 공유 코드, 업그레이드, 버그 신고.
- [아키텍처 다이어그램(Mermaid)](docs/ARCHITECTURE.md)(영어): 구성 요소, 자동 지켜보기 게이트, 한 번의 대화 흐름.
- [휴대폰 실기기 점검: 약 3분](VERIFY-CHECKLIST.md)

## 小步造物의 무료 리소스

- [小步造物 웹사이트](https://xiaobu-studio.pages.dev/?utm_source=github&utm_medium=muse_game_buddy&utm_campaign=oss_readme)
- [무료 브라우저 도구](https://xiaobu-studio.pages.dev/tools/?utm_source=github&utm_medium=muse_game_buddy&utm_campaign=oss_readme)
- [무료 AI 크레딧 10항목 자가 점검 리스트](https://xiaobu-studio.pages.dev/free-checklist/?utm_source=github&utm_medium=muse_game_buddy&utm_campaign=oss_readme)

## 개발

```bash
bun test
bun tests/validate-json.ts
```

- 기여 방법: [`CONTRIBUTING.md`](CONTRIBUTING.md)
- 변경 기록: [`CHANGELOG.md`](CHANGELOG.md)
- 라이선스: [MIT License](LICENSE) · Copyright (c) 2026 Arthur0858 / Xiaobu Studio ([小步造物 Xiaobu Studio](https://xiaobu-studio.pages.dev/))
