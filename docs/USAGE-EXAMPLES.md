# Usage Examples

[Back to README](../README.md) · [Architecture](ARCHITECTURE.md) · [3-minute phone check](../VERIFY-CHECKLIST.md)

These examples describe what to do **after** the Space is built. Installation itself is the 30-second Quick Start in the [README](../README.md#english-quick-start-about-30-seconds): paste the prompt from [`MUSE-ONE-PASTE-PROMPT.md`](../MUSE-ONE-PASTE-PROMPT.md) into Meta Muse.

## Example 1: First try without granting permissions

1. Open **小步陪玩 (Xiaobu Game Buddy)** in the Meta Muse app on your phone.
2. Use the 10-second zero-permission try on the first screen to see a character reaction before allowing camera or microphone access.
3. Allow the camera only when you want the companion to look at your game.

## Example 2: Gaming mode (hands stay on the controller)

1. Put the phone on a stand so the **rear camera** faces the TV, handheld, or monitor.
2. Keep the mode switch at the top on **Gaming**.
3. Turn on auto-watch if you want the companion to comment by itself. It samples the screen every 1.5 seconds and stays quiet during intense action; it only speaks up around pauses, and at most twice per minute.
4. Tap **Look at Screen** when you want a comment right now. This manual look is always sent.
5. Tap **Voice / Chat** to ask a question by voice or text, for example: "How do I beat this boss?"

## Example 3: Daily chat mode

1. Switch the top mode to **Daily Chat**. The camera stays off, so replies are faster and use less battery.
2. Use **Voice / Chat** to talk about your day.
3. If you want to show something, use the single photo option in this mode instead of auto-watch.

## Example 4: Life assist mode with a focus reminder

1. Switch to **Life Assist**. The companion looks only when you ask.
2. Optionally turn on the focus reminder (25 or 45 minutes). When time is up while you are speaking or a reply is being read aloud, the reminder waits until things are idle.
3. Choose "one more round" to restart the timer, or switch the reminder off.

## Example 5: Character cards and share codes

1. Create or edit a character card (up to 20 cards). Avatars are generated with the Space's native image generation and stored in your own Space.
2. To share a character's text settings, copy its compact share code. Codes start with `XBC1:` and contain only text settings such as name, personality, greeting, visual prompt, speech rate, and pitch. They never include images or personal data.
3. The receiver pastes the `XBC1:` code to recreate the same text settings.

## Example 6: Change the language

The interface follows the phone language automatically (`繁體中文`, `简体中文`, `English`, `日本語`, `한국어`). You can also pick a language in settings. If a card has not locked a voice, switching the interface language picks a matching local voice.

## Example 7: Upgrade without losing cards

1. Open **Settings → Play → ⬆️ Updates & One-Click Upgrade**.
2. Tap **Copy In-Place Upgrade Prompt**.
3. Paste it into your Muse chat. The prompt updates the existing Space and keeps character cards, avatars, and expressions.

## Example 8: Report a bug without sharing private text

1. Open **More → Advanced Diagnostics → Copy Anonymized Diagnostics**.
2. Paste the report into a [GitHub Issue](https://github.com/Arthur0858/muse-game-buddy/issues). It leaves out chat text, character names, URLs, and personal information.

## More free tools from Xiaobu Studio

- [Xiaobu Studio](https://xiaobu-studio.pages.dev/?utm_source=github&utm_medium=muse_game_buddy&utm_campaign=oss_docs)
- [Free browser tools](https://xiaobu-studio.pages.dev/tools/?utm_source=github&utm_medium=muse_game_buddy&utm_campaign=oss_docs)
- [Free 10-point AI quota self-check list](https://xiaobu-studio.pages.dev/free-checklist/?utm_source=github&utm_medium=muse_game_buddy&utm_campaign=oss_docs)
