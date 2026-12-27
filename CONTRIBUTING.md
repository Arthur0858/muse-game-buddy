# Contributing to Xiaobu Game Buddy (小步陪玩)

Thank you for helping improve **Xiaobu Game Buddy**!

## Development Setup

```bash
git clone https://github.com/Arthur0858/muse-game-buddy.git
cd muse-game-buddy
bun test
bun tests/validate-json.ts
```

## Guidelines

1. **Keep it 100% API-key-free & local-first**: Do not introduce mandatory paid external APIs or third-party trackers.
2. **5-language i18n parity**: Any user-facing UI text must include translations for `zh-TW`, `zh-CN`, `en`, `ja`, and `ko`.
3. **Zero privacy leaks**: All tests—including `tests/privacy-guard.test.ts`—must pass before opening a pull request. Never commit personal emails, device serials, local machine paths, or tokens.
4. **Backward compatibility**: Preserve existing user data in `localStorage` (`xiaobu-buddy-cards-v1`), `IndexedDB`, and Space `blobs`.

## Pull Requests

- Keep PRs focused and include unit tests under `tests/`.
- Run `bun test` and `bun tests/validate-json.ts` and confirm all checks pass.
