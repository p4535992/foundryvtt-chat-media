# Third-party notices

## Chat Images

The module is an upgrade of Chat Images by bmarian, available under the MIT License. [Chat Images project](https://github.com/bmarian/chat-images) · [MIT license](https://github.com/bmarian/chat-images/blob/main/LICENSE)

## Mediabunny

Video compression uses the `mediabunny` package, distributed under the Mozilla Public License 2.0. Copyright © Vanilagy. [Mediabunny project](https://github.com/Vanilagy/mediabunny) · [MPL-2.0 license](https://github.com/Vanilagy/mediabunny/blob/main/LICENSE)

The module vendors the published browser bundle unchanged as `src/scripts/chat-media/tools/mediabunny/mediabunny.min.js`, published at `scripts/tools/mediabunny/mediabunny.min.js`, together with the upstream license in `src/scripts/chat-media/tools/mediabunny/mediabunny.LICENSE`. The MPL-2.0 source form of the library is the published `mediabunny` package itself, and `npm run tools:update` refreshes the vendored copy from `node_modules`.

## jsquash and libwebp

WebP encoding fallback uses the `@jsquash/webp` codec build, distributed under the Apache License 2.0. Copyright © the jSquash authors. [jSquash project](https://github.com/jamsinclair/jSquash) · [Apache-2.0 license](https://github.com/jamsinclair/jSquash/blob/main/LICENSE)

The codec itself is libwebp, distributed under the BSD 3-Clause License. Copyright © 2010 Google Inc. [libwebp project](https://chromium.googlesource.com/webm/libwebp)

The module vendors the published encoder glue and binary unchanged as `src/scripts/chat-media/tools/jsquash/codec/enc/webp_enc.js` and `src/scripts/chat-media/tools/jsquash/codec/enc/webp_enc.wasm`, published at `scripts/tools/jsquash/`, with both upstream notices in the same folder. `src/scripts/chat-media/tools/jsquash/converter.mjs` is a local adapter that loads that binary; it is not a copy of the package entry point.

## libWrapper compatibility shim (upstream reference)

The upstream shim is available under the MIT License for projects that choose to bundle it. Copyright © 2021 fvtt-lib-wrapper Rui Pinheiro. [Upstream shim license](https://github.com/ruipin/fvtt-lib-wrapper/blob/master/shim/LICENSE)

## Separately installed libWrapper module

The separately installed libWrapper module uses the GNU Lesser General Public License, version 3. [libWrapper project](https://github.com/ruipin/fvtt-lib-wrapper) · [LGPLv3 license](https://github.com/ruipin/fvtt-lib-wrapper/blob/master/LICENSE)

## Foundry Virtual Tabletop

The platform has its own End User License Agreement, including the Limited License for Package Development. [Foundry Virtual Tabletop EULA](https://foundryvtt.com/article/license/)
