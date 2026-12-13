# Changelog

## [14.0.1] - 2026-12-13

### Added

- Adopted the `foundryvtt-module-template` toolchain: the Vite build pipeline, the flat ESLint configuration, Prettier formatting, and the shared `npm run check` validation chain.
- Documented the public surface with JSDoc types, validated by `npm run types` through `tests/types/consumer.js`.

### Changed

- Moved the feature code under `src/scripts/chat-media/`, split into `components`, `processors`, `share-media`, `lib`, and `utils`.
- Registered the module settings from `src/scripts/chat-media/settings.js` and the chat hooks from `src/scripts/chat-media/hooks.js`.
- Consolidated the styles into `src/styles/module.scss` and the translations into `src/lang/en.json` and `src/lang/pt-BR.json`.
- Routed runtime logging through the shared `src/scripts/logger.js` logger.

### Removed

- Dropped the legacy `vite.config.mjs`, `.eslintrc.json`, `.eslintignore`, `tsconfig.json`, and `utils/` pack scripts, superseded by the template toolchain.
- Removed the unused `src/languages/` folder and the per-file style sheets now merged into `src/styles/module.scss`.
- Dropped the unused `browser-image-compression.d.ts` declaration, because the source contract accepts only JavaScript runtime files under `src/`.

## Legacy history

### 14.0.0-1

- v14 compatibily https://github.com/p4535992/foundryvtt-chat-media/pull/18

### 13.0.2

- clean up, style fixes, video playback and settings, ideas ty to @ThreeHats https://github.com/p4535992/foundryvtt-chat-media/pull/10

### 13.0.1

- Add portugese language ty to @Kharmans https://github.com/p4535992/foundryvtt-chat-media/pull/8

### 13.0.0

- Update for v13, but still compatible with v12, ty very much to @ThreeHats for the big wotk done on the PR https://github.com/p4535992/foundryvtt-chat-media/pull/7

### 12.0.1

- Bug fix: https://github.com/p4535992/foundryvtt-chat-media/issues/4

### 12.0.0

- Full v12 compatibility

### 3.3.6

- Add v12 compatibility

### 3.3.5

- Manage exception
- add flags for urls on chat data https://github.com/p4535992/foundryvtt-chat-media/issues/2

### 3.3.4

- patch null pointer message data eception

### 3.3.3

- Fix cimage prefix on chat message text

### 3.3.0-1-2

- Upgrade for v11
