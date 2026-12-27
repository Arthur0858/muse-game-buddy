# Security Policy

## Privacy & Local-First Architecture

**Xiaobu Game Buddy (小步陪玩)** is designed as a 100% local-first mobile Meta Muse Space:

- **Zero API keys required**: No external LLM, TTS, or analytics API keys are stored in this repository or required by users.
- **Zero tracking / zero telemetry**: The app does not send analytics, crash reports, or chat history to any third-party server.
- **Local storage only**: Character cards, voice preferences, lightweight companion memory, and uploaded images stay inside your device's `localStorage`, `IndexedDB`, and your own Meta Muse Space `blobs`.
- **Optional update check**: The frontend performs a read-only check against GitHub's public Releases API (4s timeout) and silently degrades if offline or blocked by WebView CSP. No user data is sent.

## Supported Versions

| Version | Supported |
| --- | --- |
| `2.1.x` | Yes |
| `< 2.1.0` | Please upgrade in-place via the built-in one-click upgrade prompt |

## Reporting a Vulnerability

If you discover a security or privacy issue, please open a private security advisory on GitHub (`Arthur0858/muse-game-buddy`) or file a minimal report without posting sensitive credentials. We aim to respond within 72 hours.
