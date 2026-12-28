# Architecture

[Back to README](../README.md) · [Usage examples](USAGE-EXAMPLES.md) · [Space source map](../mobile-space/README.md)

Xiaobu Game Buddy runs inside a **Meta Muse mobile Space**. The phone renders the interface, the Space's own server actions store each turn, and the Muse task agent writes the reply. No external API key, no self-hosted server, and no third-party analytics.

## Components

```mermaid
flowchart TB
    subgraph Phone["Phone: Meta Muse app (Android / iOS WebView)"]
        subgraph Client["Client (React + TypeScript)"]
            HUD["5-language HUD<br/>3 modes: gaming / daily / life assist"]
            CAM["Rear camera<br/>64x36 grayscale sampling every 1.5 s"]
            GATE["gate.ts<br/>anti-interruption gate"]
            TTS["speech.ts<br/>Web Speech TTS, tap to interrupt"]
            SHARE["share-card.ts<br/>XBC1 share codes (text only)"]
        end
        subgraph Local["On-device storage"]
            LS["localStorage<br/>cards, settings, light memory"]
            IDB["IndexedDB<br/>uploaded images"]
        end
    end

    subgraph Space["Your Meta Muse Space"]
        ACT["Server actions (TypeScript)<br/>sendBuddyTurn, getBuddyTurn,<br/>getBuddyFrame, saveBuddyReply"]
        DB["buddy_turns table"]
        AGENT["Muse task agent<br/>multimodal vision / LLM"]
        IMG["Native image generation<br/>avatars and expressions"]
        BLOBS["Space blobs<br/>generated images"]
    end

    CAM --> GATE
    GATE -- "path: auto (only when allowed)" --> ACT
    HUD -- "path: chat / look" --> ACT
    ACT --> DB
    ACT -- "spawn task" --> AGENT
    AGENT -- "reads frame if needed" --> ACT
    AGENT -- "saveBuddyReply" --> ACT
    HUD -- "poll getBuddyTurn every 1 s" --> ACT
    ACT -- "reply text" --> TTS
    HUD <--> LS
    HUD <--> IDB
    HUD -- "generate avatar" --> IMG
    IMG --> BLOBS
```

## Auto-watch decision (gaming mode)

The gate decides whether an automatic screenshot is worth sending, so the companion does not talk over intense moments.

```mermaid
flowchart TD
    A["Sample 64x36 grayscale frame<br/>every 1.5 s"] --> B{"Mean difference<br/>vs previous frame"}
    B -- "0.25 or more" --> C["Intense action:<br/>stay quiet"]
    B -- "0.12 to 0.25" --> D["Scene change:<br/>wait for 2 calm samples"]
    B -- "0.035 or less,<br/>3 samples in a row" --> E["Pause in play:<br/>consider sending once"]
    E --> F{"Cooldown 25 s,<br/>max 2 auto sends per minute,<br/>not near-duplicate of last sent frame"}
    F -- "blocked" --> C
    F -- "allowed" --> G["Send JPEG<br/>(max width 576, quality 0.72)<br/>path: auto"]
    H["Player taps<br/>Look at Screen"] --> G2["Always send<br/>path: look"]
```

Thresholds above are the rules written in [`MUSE-ONE-PASTE-PROMPT.md`](../MUSE-ONE-PASTE-PROMPT.md) and implemented in `mobile-space/client/src/core/gate.ts`.

## Turn lifecycle

```mermaid
sequenceDiagram
    participant P as Player
    participant C as Client
    participant S as Space actions
    participant A as Muse task agent
    P->>C: Voice / Chat, Look, or auto-watch trigger
    C->>S: sendBuddyTurn (text and/or JPEG)
    S->>S: store turn in buddy_turns
    S->>A: spawn task
    A->>S: getBuddyFrame (if the turn has an image)
    A->>S: saveBuddyReply (reply, sawImage, heardAudio)
    loop every 1 s
        C->>S: getBuddyTurn
    end
    S-->>C: reply text
    C-->>P: subtitles + speechSynthesis playback
```

## Where things are stored

| Data | Location |
| --- | --- |
| Character cards, preferences, lightweight memory | `localStorage` on the device |
| Uploaded images | `IndexedDB` on the device |
| Generated avatars and expressions | Your own Space `blobs` |
| Turn records | `buddy_turns` in your own Space |

The only optional network request made by the app itself is a read-only update check against GitHub's public Releases API. It sends no user data and fails silently when blocked.
