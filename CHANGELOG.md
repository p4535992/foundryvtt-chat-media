# Changelog

## [Unreleased]

## [14.1.2] - 2026-12-20

### Changed

- Updated the Brazilian Portuguese translation to clarify upload limits and GIF conversion, and revised labels for video playback and module settings.

## [14.1.1] - 2026-12-19

### Fixed

- Package only runtime files from `src/` and compiled packs. Keep the wiki, tests and repository documents out of the module ZIP.

## [14.1.0] - 2026-12-14

### Added

- Compressed every media file queued for a chat message before the upload: images are re-encoded to WebP with the native canvas encoder, keeping the alpha channel, and videos are transcoded to WebM through WebCodecs through the `mediabunny` package.
- Added audio support to the chat sidebar: MP3, WAV, M4A, AAC, FLAC, Ogg, Opus and WebM audio files can be queued like images and videos, are transcoded to Ogg Opus through WebCodecs and `mediabunny`, and are rendered in the chat message with an audio player. A client without WebCodecs or without Ogg playback keeps the original file.
- Added the _Convert animated GIFs to WebM_ setting, enabled by default, which re-encodes animated GIF and APNG files as loopable WebM videos through the WebCodecs `ImageDecoder` and keeps the original file when the result is not smaller.
- Added `src/scripts/chat-media/tools/` with one folder per browser tool, published to `scripts/tools/`: `mediabunny/` with its MPL-2.0 notice and `jsquash/` with the libwebp encoder glue, binary and both upstream notices. `npm run tools:update` refreshes them from the versions pinned in `package.json`.
- Added `src/scripts/chat-media/tools/jsquash/converter.mjs`, a local adapter that encodes WebP with the vendored libwebp binary when the browser cannot encode it natively, so Firefox and Safari clients also store smaller `.webp` images.
- Widened the conversion routing to every format the pipeline can handle: `.ico` and `.jfif` images join the WebP path, `.mp3`, `.wav`, `.m4a`, `.aac`, `.flac`, `.ogg`, `.oga`, `.opus` and `.weba` join the new Ogg Opus path, and `.mov`, `.mkv`, `.ts`, `.mts`, `.m2ts` and `.3gp` join the WebM path, so a file with a missing MIME type is still compressed.
- Added `isAnimatedWebp`, which reads the `VP8X` flags of a WebP file so an animated WebP is no longer flattened to its first frame: it is uploaded unchanged, or converted to a looping `.webm` when the animated-image setting is enabled.
- Added an optional integration with the [Share Media](https://github.com/mech-tools/share-media) module: when it is active, a Gamemaster who clicks an image or a video in a chat message opens its share selector (popout, fullscreen, chat or scene, to everyone or to a selection) instead of the built-in popout, while players, worlds without the module and failing share calls keep the built-in popout. The loop and mute state of the clicked video is passed to the share form.
- Declared `share-media` in the `relationships.recommends` list of `src/module.json`, so the add-on browser reports the optional integration.
- Added the _Maximum upload size_ world setting, 5 MB by default, which refuses a media whose compressed result is still larger than the limit and warns the client; a file that the compression brings under the limit is uploaded with a notice, and `0` disables the limit.
- Added the Italian localization in `src/lang/it.json`, covering the media settings, the upload notices and the module diagnostics, and declared it in the manifest `languages` list.
- Added the Russian localization in `src/lang/ru.json`, covering the media controls, the upload notices and the module settings, and declared it in the manifest `languages` list. Thanks to nPocTo_4eJI and evsey9 for the original translation in [#19](https://github.com/p4535992/foundryvtt-chat-media/pull/19).

### Changed

- Replaced the vendored `browser-image-compression` bundle with `src/scripts/chat-media/processors/media-optimizer.js`, which reduced `module.js` from 103.5 kB to 55.8 kB and loads the video toolkit only when a video is queued.
- Loaded `mediabunny` and the jsquash adapter from the vendored `scripts/tools/` files through lazy `import()` calls resolved from `import.meta.url`, so the 748 kB library stays out of `module.js` and is downloaded only when a conversion needs it.
- Uploaded animated GIF/APNG files, SVG vector graphics and formats without a browser decoder unchanged, and kept the original file whenever compression fails or produces a bigger result.
- Named the uploaded file after the compressed result, so the preview and the chat message describe the extension and MIME type that were actually stored.
- Registered the chat media preferences one by one in `src/scripts/chat-media/settings.js`, replacing the shared definition array and the internal `getMediaSettings`/`MEDIA_SETTING_KEYS` helpers with the explicit `game.settings.register` calls used by the sibling modules.
- Renamed the shared media helpers from `src/scripts/chat-media/lib/lib.js` to `src/scripts/chat-media/media-helper.js` and updated every importer.
- Moved `mediabunny` and `@jsquash/webp` to `devDependencies`, because only the vendoring script reads the installed packages.
- Centralized the video playback preferences in `getVideoSettings()` and `videoAttributes()` in `src/scripts/chat-media/media-helper.js`, so the chat command, the sidebar preview, the upload preview and the popout read the four settings once instead of four times each.
- Returned a copy of the queued media from `getImageQueue()`, so callers can no longer mutate the upload queue by accident.
- Rewrote the chat controls on the native DOM API: the upload area, the upload button, the upload spinner, the preview strip and the drag-and-drop handlers now use `querySelector`, `append`, `before`, `classList` and `addEventListener` instead of the jQuery collection returned by Foundry, so the module no longer depends on the undeclared global `$`.
- Enabled the _Convert animated GIFs to WebM_ setting by default, because the conversion is where the size saving is largest: a 2,103,897-byte animated GIF stored by the laboratory scenario became a 9,543-byte WebM, and a world that prefers the original file can still turn the setting off.
- Limited a drag and drop or a paste to one media at a time: only the first supported file or URL of the payload is queued, while the upload button still accepts a multi-file selection.

### Fixed

- Fixed the player client failing its `ready` initialization when the upload folder was missing: `createUploadFolder` now skips clients without the upload permission and logs a failed folder creation instead of throwing from the ready hook.
- Fixed the upload button never appearing on Foundry 13 and 14: the button and its hidden file input are now appended to `#chat-controls .control-buttons`, because the `#roll-privacy` anchor used before no longer exists, and they fall back to the legacy anchor and then to the chat input.
- Fixed the upload pipeline failing when a queued media id started with a digit: `removeAllFromQueue` and the remove button now match the preview by `id` instead of building a CSS selector, so the message is created and the queue is emptied instead of throwing a `SyntaxError`.
- Fixed a paste or a drop keeping only a private URL that other clients cannot open: the file found in the payload is now uploaded, and an HTML image without a file is downloaded and re-uploaded, keeping the original link when the download fails. Thanks to ChrisRosser for [#20](https://github.com/p4535992/foundryvtt-chat-media/pull/20).
- Fixed an image being posted twice on Foundry 14: the module claims the paste or drop before the chat editor uploads and inserts its own copy, while a paste that also carries text keeps the editor content. Fixes [#21](https://github.com/p4535992/foundryvtt-chat-media/issues/21).
- Fixed the media of another client failing to load: a source that points to the Foundry host of the uploader is stored as a root-relative path, so every client resolves it against its own host. Fixes [#11](https://github.com/p4535992/foundryvtt-chat-media/issues/11).
- Fixed the generic "Unable to load image" label: the image in the message uses the file name, or the last segment of its URL, as alternative text, and a media that cannot be loaded is reported in the browser console with its source. References [#6](https://github.com/p4535992/foundryvtt-chat-media/issues/6).

### Removed

- Removed the vendored `src/scripts/browser-image-compression/` bundle together with its ESLint, Prettier, TypeScript and TypeDoc exclusions.
- Removed the unused `MediaPopout._handleShareMedia` entry point, which the Share Media bridge replaced, and the unused `after`, `each` and `scrollBottom` jQuery helpers.
- Removed `src/scripts/chat-media/utils/jquery-wrappers.js`, whose pass-through helpers the native DOM calls replaced.
- Removed the commented-out `SaveValueType` typedef and the unused `isFileDocument`, `isFileFont` and `isFile3D` sketches from `file-processor.js`.

## [14.0.1] - 2026-12-13

### Added

- Adopted the `foundryvtt-module-template` toolchain: the Vite build pipeline, the flat ESLint configuration, Prettier formatting, and the shared `npm run check` validation chain.
- Documented the public surface with JSDoc types, validated by `npm run types` through `tests/types/consumer.js`.
- Covered the chat media command parsing, media rendering, upload queue, popout and permission helpers with `tests/chat-media.test.js`.
- Covered the single-initialization guards of the chat controls with `tests/chat-media-ui.test.js`, which drives a minimal jQuery stand-in and counts insertions, listeners, and hook registrations.

### Changed

- Moved the feature code under `src/scripts/chat-media/`, split into `components`, `processors`, `share-media`, `lib`, and `utils`.
- Renamed the chat media sources to the template's kebab-case file convention: `chat-resolver.js`, `chat-message.js`, `chat-sidebar.js`, `upload-area.js`, `upload-button.js`, `loader.js`, `file-processor.js`, `media-popout.js`, `jquery-wrappers.js`, and `utils.js`.
- Collected the media sources through one `collectSources` helper shared by the image and video renderers, replacing four copies of the token cleanup.
- Stored only the media sub-type in the message flags; the write-only `urls` copy was dropped.
- Registered the module settings from `src/scripts/chat-media/settings.js` and the chat hooks from `src/scripts/chat-media/hooks.js`.
- Consolidated the styles into `src/styles/module.scss` and the translations into `src/lang/en.json` and `src/lang/pt-BR.json`.
- Routed runtime logging through the shared `src/scripts/logger.js` logger.

### Fixed

- Re-enabled the chat input and hid the spinner through `try/finally` when a queued upload cannot be previewed or the upload area is missing.
- Attached the chat media controls, the upload area and the `preCreateChatMessage` handler only once per client, so a retried initialization cannot duplicate previews or messages.
- Detected video sources whose URL carries a query string or a fragment instead of treating them as images.

### Removed

- Dropped the legacy `vite.config.mjs`, `.eslintrc.json`, `.eslintignore`, `tsconfig.json`, and `utils/` pack scripts, superseded by the template toolchain.
- Removed the unused `src/languages/` folder and the per-file style sheets now merged into `src/styles/module.scss`.
- Dropped the unused `browser-image-compression.d.ts` declaration, because the source contract accepts only JavaScript runtime files under `src/`.
- Removed the unused `onRenderChatMessage` jQuery renderer and the unreachable `MULTILINE_COMMANDS` branch of `_parseChatMessage`, which only listed roll commands absent from `PATTERNS`.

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
