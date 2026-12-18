# Verification

## Version 14.1.0

Version 14.1.0 adds the ModuleApi readiness and settings contract, explicit identity constants, native Foundry 14 queries, and the opt-in SocketlibProxy. Development dependencies are pinned in package.json and resolved in the committed package-lock.json; use npm ci for reproducible installations.

The validation gates for this release include:

- ESLint for JavaScript and a source-contract check for JSON, the three identity files, literal constants, version equality, and translation roots matching the manifest ID.
- Prettier formatting checks using the repository's configuration.
- Behavioral tests with the built-in Node test runner for API readiness, native query registration, caller authorization, per-user results, guarded socket alias serialization, and targeted identity changes.
- Compatibility-proxy tests for instance-method signatures, handler registration and ownership, variadic arguments, return values, recipient selection, and background broadcast errors.
- Release tests for tag creation, stable and prerelease policies, interrupted uploads, draft recovery, and publication guards.
- A production Vite build and distribution validation, including structural language namespaces, injected Sass identity, and reusable settings resources.
- An isolated release build, exact-tag manifest validation, ZIP layout and checksum checks, and byte-for-byte comparison of both manifest copies.

Publication uses the explicit version entered in the Create Release workflow and requires its exact dated changelog entry. Source manifest, package, and literal MODULE_VERSION remain synchronized for development builds; release packaging stamps the selected version only into generated artifacts. Tags use strict, unprefixed SemVer. The stable channel rejects prerelease suffixes; the prerelease channel requires one.

Run `npm run check` before preparing a release. It builds the module, compiles declared source packs in a temporary directory, and verifies the combined distribution. The check leaves development compendiums in place. The GitHub Check workflow uses the same command. The Create Release workflow repeats these checks for both channels and verifies the uploaded module.json and module.zip before publishing the release.

The `SocketlibProxy` tests exercise cached access and shared readiness, registration ownership, handler names and function-reference lookup, strict caller authorization, frozen sender context, variadic JSON arguments, and preservation of `undefined` results. They also cover current-GM selection, recipient filtering without input mutation, broadcasts that do not await handlers, background error reporting, and lifecycle cleanup.

These controlled tests validate the adapter contract without emulating all socketlib behavior or establishing real Foundry delivery. The native payload/options API and per-user result map remain separate from compatibility broadcasts. Use the [migration guide](socketlib-migration.md) when choosing the interface and interpreting its promises.

## Version 14.0.0: historical baseline

The initial release was published on 2026-11-19 under the legacy tag `v14.0.0`, from commit `f1b35fb1f6bf8e0fc3de3ef062766b5f71565558`. Its tag and published assets remain the historical record. The first release was prepared with Node.js 24.22.3 and npm 11.9.0.

The current API, identity, native-query, and compatibility-proxy checks above describe the 14.1.0 release scope; they do not retroactively verify those features in the original 14.0.0 artifact. Current publication uses unprefixed tags, beginning with `14.1.0`, and preserves the original prefixed tag.

## Build tools on Foundry 14.371

On 2026-12-02, the build tools were checked with the official Foundry 14.371 Node distribution and Node 24.22.3. On a clean checkout with a declared Scene pack, `npm run check` passed before any development pack existed. The Foundry CLI compiled and extracted a Scene with an embedded Level, preserving both document IDs. The `BaseModule` schema from 14.371 validated the release manifest. The LevelDB driver bundled with that build opened the database from the release ZIP and read both records.

The launcher selected the configured Node entry point and user data directory. Foundry reported generation 14, build 371 and requested a license signature. The test environment blocked the local listening socket, so the session ended before a world or browser client could connect.

## Foundry runtime validation

On 2026-12-02, the production build loaded in a licensed Foundry 14.371 world running D&D5e 6.1.2 with separate GM and player browser sessions. Both clients reached API readiness. The loaded manifest reported `minimum`, `verified` and `maximum` as `"14"`.

The player opened and closed the settings window, received the correct module status from the GM through the native socket and the positional adapter, and received successful results from both connected users in a native broadcast. The service rejected a GM-only action from the player and a query to an unknown user ID. The runtime socket alias matched the API service and both manifest serializers preserved the true socket flag. No uncaught browser errors were observed during these checks.

Repeat the [runtime smoke tests](runtime.md) and [adapter checks](socketlib-migration.md#runtime-validation) after changing the template in a derived module. The runtime result above covers the named scenarios on build 14.371.

## Chat media compression

The chat media upload pipeline compresses every queued file before `FilePicker.upload`: images are re-encoded to WebP through the native canvas encoder, videos are transcoded to WebM through WebCodecs with `mediabunny`, and audio files are transcoded to Ogg Opus with the same library. Animated GIF/APNG files are uploaded unchanged unless the _Convert animated GIFs to WebM_ setting is enabled; SVG vector graphics and formats without a browser decoder are always uploaded unchanged, and the original file is kept whenever compression fails, produces a bigger result, or the client cannot play Ogg back.

### Local browser lab (Chromium 143, headless, 2026-12-14)

The optimizer was executed outside Foundry in a Chromium page that imports the module sources directly and generates its own fixtures. The harness lives in the git-ignored `.test-tmp/` folder (`node .test-tmp/serve.mjs`, then open `http://127.0.0.1:4173/.test-tmp/lab.html`), so it is a local tool and not part of the shipped module. It loads `mediabunny` from the vendored `src/scripts/chat-media/tools/mediabunny/mediabunny.min.js` file and the WebP fallback from `src/scripts/chat-media/tools/jsquash/converter.mjs`, the same files the build publishes to `scripts/tools/`, so the run also proves that both lazy `import()` calls resolve and load once. Reported support: `OffscreenCanvas`, `VideoEncoder`, `AudioEncoder`, `ImageDecoder`, `createImageBitmap`, the `vp9`, `vp8` and `avc` encoders, and the `opus` audio encoder (`vorbis` is unavailable, so the audio path always picks Opus).

| Fixture                                     | Strategy      | Input    | Output       | Ratio | Notes                                                  |
| ------------------------------------------- | ------------- | -------- | ------------ | ----- | ------------------------------------------------------ |
| PNG with alpha, 900×650                     | `image`       | 26.9 kB  | 9.3 kB WebP  | 0.35  | Corner alpha `0`, centre `255`: transparency preserved |
| Same PNG, native WebP encoder disabled      | `image`       | 26.9 kB  | 7.7 kB WebP  | 0.29  | jsquash/libwebp fallback, corner alpha `0`             |
| JPEG, 900×650                               | `image`       | 123.8 kB | 37.9 kB WebP | 0.31  |                                                        |
| WebP, 900×650                               | `image`       | 66.0 kB  | 37.5 kB WebP | 0.57  | Re-encoded, still smaller                              |
| SVG, 200×100                                | `passthrough` | 115 B    | 115 B        | 1.00  | Byte-identical                                         |
| Animated GIF, 1280×720, 23.2 s, setting off | `passthrough` | 13.9 MB  | 13.9 MB      | 1.00  | Byte-identical                                         |
| Same GIF, setting on                        | `animation`   | 13.9 MB  | 5.6 MB WebM  | 0.40  | Playable, 1280×720, 23.167 s, 4.7 s to encode          |
| WebM VP9, 1280×720, 2 s                     | `video`       | 1.18 MB  | 752 kB WebM  | 0.64  | Playable, 1280×720, 2.0 s                              |
| MP4 AVC, 1280×720, 2 s                      | `video`       | 2.06 MB  | 754 kB WebM  | 0.37  | Playable, 1280×720, 2.0 s                              |
| MOV AVC, 1280×720, 2 s                      | `video`       | 2.06 MB  | 754 kB WebM  | 0.37  | Playable, 1280×720, 2.0 s                              |
| MKV VP9, 1280×720, 2 s                      | `video`       | 1.18 MB  | 754 kB WebM  | 0.64  | Playable, 1280×720, 2.0 s                              |
| WAV audio, 44.1 kHz mono, 3 s               | `audio`       | 264.6 kB | 13.3 kB OGG  | 0.05  | Playable, 3.0 s, Ogg Opus                              |
| Same Ogg Opus file fed back in              | `audio`       | 13.3 kB  | 12.9 kB OGG  | 0.97  | Re-encoded, still playable, 3.0 s                      |

Not covered by the lab: AVIF encoding (that Chromium build falls back to PNG in `canvas.toBlob`, so no AVIF fixture could be generated), MP3/M4A/FLAC/AAC audio sources (the harness can only synthesise WAV and Ogg Opus, because mediabunny has no MP3 encoder to build the other fixtures), BMP/TIFF sources, and any file above the 100 MB video cap. Those paths keep the original file by design.

### Foundry checks still pending

The lab proves the encoders and the fallback contract, but not the Foundry upload path. Complete these checks in a licensed world before recording a result:

- Queue a PNG with transparency, a JPEG, and a WebP screenshot; confirm each stored file is `.webp`, smaller than the source, and still transparent where expected.
- Queue an MP4, a MOV, an MKV and a WebM clip; confirm each stored file is `.webm`, plays in the chat message, and keeps its audio when the source had audio.
- Queue an MP3, a WAV and an M4A file; confirm each stored file is `.ogg`, plays from the chat message player, and that a file which does not shrink keeps its original extension.
- Enable _Convert animated GIFs to WebM_, queue an animated GIF, and confirm the stored `.webm` loops in chat with the video settings applied; disable it and confirm the GIF is stored unchanged.
- Queue an animated WebP with the setting disabled; confirm it is stored unchanged with every frame, and that enabling the setting converts it to a looping `.webm`.
- Queue an SVG and a TIFF; confirm both are stored with their original extension and unchanged bytes.
- Queue a video with WebCodecs unavailable; confirm the upload still succeeds with the original file and a console warning.
- Queue an audio file with WebCodecs unavailable; confirm the upload still succeeds with the original file and a console warning.
- Open the same world in Safari, queue an MP3; confirm the upload keeps the original file, because that client cannot play Ogg back.
- Watch the browser network panel while the module loads and while a video or an audio file is queued; confirm `modules/chat-media/scripts/tools/mediabunny/mediabunny.min.js` is requested only for the conversion, not at startup, and returns `200` with a JavaScript content type.
- Open the same world in Firefox or Safari, queue a PNG with transparency and confirm the stored file is a smaller `.webp`; the client must request `modules/chat-media/scripts/tools/jsquash/converter.mjs` and `codec/enc/webp_enc.wasm` only for that conversion.

Record the Foundry build, the browser client, and the observed sizes when the checks are completed.

### Paste and drop on Foundry 14

Foundry 14 uploads and inserts a pasted or dropped image on its own through the ProseMirror image plugin. Chat Media listens on `#chat-message` in the capture phase and claims the event when the payload carries a supported file or an image-only HTML fragment, so the media is queued once and the editor never inserts a second copy; a paste that also carries text stays with the editor. The private lab covers this path with the paste case of `media_upload_lab`, on build 14.371 with `dnd5e` 6.1.2.

| Check                                          | Result                                                                                                                           |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Paste one PNG on `.editor-content.ProseMirror` | Event claimed (`defaultPrevented: true`), editor content empty, one preview, one `.chat-media-image` in the sent message         |
| Same paste with the build before the change    | Event not claimed (`defaultPrevented: false`) and the editor inserted its own copy, which is the duplicate reported in the issue |
| Drop a PNG and a WAV in one payload            | One preview and one media, because the second file of the payload is ignored                                                     |

### Share Media integration

The optional hand-off to [Share Media](https://github.com/mech-tools/share-media) is covered by unit tests in `tests/chat-media.test.js`, which drive a mocked `game.modules` entry and assert the API call, the video settings forwarded, the player fallback, the inactive-module case, and the failing-call fallback.

The private Foundry lab (`module-server-private`) ran the same flow against a real world with the scenarios in `scenarios/modules/chat-media/integrations/` and recorded these results:

| Check                                               | Result                                                                              |
| --------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Gamemaster clicks a chat image                      | Share Media selector opens (`shm-share-selector-60`); no built-in popout            |
| Gamemaster clicks a chat video                      | Share Media selector opens (`shm-share-selector-61`); no built-in popout            |
| Player clicks a chat image                          | Built-in `image-popout` opens; no Share Media selector                              |
| Player clicks a chat video                          | Built-in `image-popout` opens with the `MediaPopout` video; no Share Media selector |
| Player client initialization with the module active | `ready` completes; the upload folder is not browsed or created                      |

Environment: Foundry Virtual Tabletop 14.371, `dnd5e` 6.1.2, Share Media 3.14.3, Chat Media 14.0.1 (dist), Chromium through Playwright, world `lab-dnd5e` with a Gamemaster and a PLAYER client.

Still to confirm in a licensed world:

- Confirm the video form opens with the loop and mute values of the clicked video; the selector does not expose them in its application options, so the unit tests remain the only evidence for that hand-off.
- Disable Share Media and click an image and a video; the unit tests cover the inactive-module branch, the lab run did not repeat it.
- Click an audio file; confirm it keeps playing inline, because Share Media shares images and videos only.
- Confirm the add-on browser lists Share Media as a recommended module for Chat Media.

Record the Foundry build, the Share Media version, and the browser clients used when the remaining checks are completed.

## Maintaining the verification record

Keep release-specific test results separate from compatibility claims. Adding a dependency, integration, compendium, or permission-sensitive feature may require additional focused checks. Record the exact Foundry build and client roles used when completing runtime validation.
