# Vendored browser tools

Each folder holds one browser tool copied verbatim from `node_modules`, so the published module can load it as a plain ES module or WebAssembly binary instead of bundling it into `module.js`.

| Folder        | Source          | Used for                                                         |
| ------------- | --------------- | ---------------------------------------------------------------- |
| `mediabunny/` | `mediabunny`    | WebM and Ogg container work for video, audio and animated images |
| `jsquash/`    | `@jsquash/webp` | WebP encoding when the browser cannot encode it natively         |

The pinned versions are the ones declared in the root `package.json`, and every vendored file must match the installed package byte for byte.

## Layout

```text
tools/
  mediabunny/
    mediabunny.min.js      mediabunny → dist/bundles/mediabunny.min.mjs
    mediabunny.LICENSE     mediabunny → LICENSE (MPL-2.0)
  jsquash/
    converter.mjs          authored adapter, not copied from the package
    meta.js                @jsquash/webp → meta.js (default encoder options)
    codec/enc/webp_enc.js  @jsquash/webp → codec/enc/webp_enc.js
    codec/enc/webp_enc.wasm @jsquash/webp → codec/enc/webp_enc.wasm
    jsquash.LICENSE        @jsquash/webp → LICENSE (Apache-2.0)
    webp.LICENSE           @jsquash/webp → codec/LICENSE.codec.md (libwebp, BSD-3)
```

`jsquash/converter.mjs` is written in this repository: the package entry point `@jsquash/webp/encode.js` imports the bare specifier `wasm-feature-detect`, which Foundry cannot resolve, and it lets Emscripten fetch the binary implicitly. The adapter imports the vendored codec glue directly, merges the vendored `meta.js` defaults (the WebAssembly binding rejects partial option objects) and passes the binary it fetches from `./codec/enc/webp_enc.wasm`, so the module works over any static route and MIME type.

## Updating

```bash
npm install
npm run tools:update
npm run check
```

`npm run tools:update` copies every file listed in `build/sync-tools.js` and fails when `node_modules` does not match the `package.json` pin. `npm run check` runs the same comparison in read-only mode, so a stale copy fails the build. Never edit the vendored files by hand: change the dependency version, reinstall, and rerun the script.

## Runtime use

`src/scripts/chat-media/processors/media-optimizer.js` loads both tools lazily:

```js
import(new URL("./scripts/tools/mediabunny/mediabunny.min.js", import.meta.url).href);
import(new URL("./scripts/tools/jsquash/converter.mjs", import.meta.url).href);
```

The build copies this folder to `dist/chat-media/scripts/tools/`, next to the published `module.js`, so both URLs resolve inside Foundry. Nothing here is part of `module.js`: mediabunny is downloaded only when a video, an audio file or an animated GIF is queued, and jsquash only when the browser cannot encode WebP itself (Firefox and Safari, where the native canvas encoder returns PNG).
