# Chat Media

![Latest Release Download Count](https://img.shields.io/github/downloads/p4535992/foundryvtt-chat-media/latest/module.zip?color=2b82fc&label=DOWNLOADS&style=for-the-badge)

[![Forge Installs](https://img.shields.io/badge/dynamic/json?label=Forge%20Installs&query=package.installs&suffix=%25&url=https%3A%2F%2Fforge-vtt.com%2Fapi%2Fbazaar%2Fpackage%2Fchat-media&colorB=006400&style=for-the-badge)](https://forge-vtt.com/bazaar#package=chat-media)

![Foundry Core Compatible Version](https://img.shields.io/badge/dynamic/json.svg?url=https%3A%2F%2Fraw.githubusercontent.com%2Fp4535992%2Ffoundryvtt-chat-media%2Fmaster%2Fsrc%2Fmodule.json&label=Foundry%20Version&query=$.compatibility.verified&colorB=orange&style=for-the-badge)

![Latest Version](https://img.shields.io/badge/dynamic/json.svg?url=https%3A%2F%2Fraw.githubusercontent.com%2Fp4535992%2Ffoundryvtt-chat-media%2Fmaster%2Fsrc%2Fmodule.json&label=Latest%20Release&prefix=v&query=$.version&colorB=red&style=for-the-badge)

[![Foundry Hub Endorsements](https://img.shields.io/endpoint?logoColor=white&url=https%3A%2F%2Fwww.foundryvtt-hub.com%2Fwp-json%2Fhubapi%2Fv1%2Fpackage%2Fchat-media%2Fshield%2Fendorsements&style=for-the-badge)](https://www.foundryvtt-hub.com/package/chat-media/)

![GitHub all releases](https://img.shields.io/github/downloads/p4535992/foundryvtt-chat-media/total?style=for-the-badge)

[![Translation status](https://weblate.foundryvtt-hub.com/widgets/chat-media/-/287x66-black.png)](https://weblate.foundryvtt-hub.com/engage/chat-media/)

### If you want to buy me a coffee [![alt-text](https://img.shields.io/badge/-Patreon-%23ff424d?style=for-the-badge)](https://www.patreon.com/p4535992)

## Summary

Chat Media adds images, video and audio to the chat log. Files are uploaded to the configured Foundry folder. Chat commands can also display media directly from a URL.

The module is an upgrade of [Chat Images](https://github.com/bmarian/chat-images).

## Features

### Media commands

Send a chat message with one of these commands to convert a URL into media:

```text
cimage <URL TO IMAGE>
```

```text
cvideo <URL TO VIDEO>
```

### Upload from the chat sidebar

The upload button accepts multiple files. Pasting or dropping media queues only the first supported file. When the clipboard also contains an image URL, the file takes priority so other players can see the image without access to the original site.

If the pasted or dropped HTML contains only an image link, Chat Media tries to upload a copy when you have upload permission. Images already hosted on the Foundry server keep their existing paths. If the remote site blocks the download, the message keeps the original link and each player needs access to it.

Every queued file is compressed in the browser before the upload: images are re-encoded to WebP with the alpha channel preserved, videos are transcoded to WebM through WebCodecs, and audio files are transcoded to Ogg Opus. Animated GIF/APNG files are re-encoded as loopable WebM videos by default, with their transparency flattened; the _Convert animated GIFs to WebM_ setting turns that off and uploads them unchanged. SVG vector graphics and formats the browser cannot decode are always uploaded unchanged. A file is always kept when compression fails or produces a bigger result. A media whose compressed result is still larger than the _Maximum upload size_ setting (5 MB by default, `0` disables the limit) is not uploaded and the client is warned; a file that the compression brings under the limit is uploaded with a notice.

Any image the browser can decode becomes WebP: PNG, JPEG, WebP, AVIF, BMP and ICO, plus HEIC where the platform decodes it. Any video container mediabunny can demux becomes WebM: MP4, M4V, MOV, WebM, MKV, OGG, MPEG-TS and 3GP. Any audio file mediabunny can demux becomes Ogg Opus: MP3, WAV, M4A, AAC, FLAC, Ogg, Opus and WebM audio, so a queued song is stored smaller and plays from the chat message with its own player. The WebP encoder falls back to a vendored libwebp build on browsers without native WebP encoding, so Firefox and Safari compress images too; video and audio transcoding still require WebCodecs, and audio is converted only when the browser can play Ogg back, so a client without that support uploads the original file. SVG and TIFF stay untouched, because rasterizing a vector graphic would be a downgrade and Chromium has no TIFF decoder.

![usage](./wiki/example.gif)

### Media popout

Rendered media can be opened in a dedicated popout dialog, so images and videos can be inspected without leaving the chat.

### Share Media integration

When the [Share Media](https://github.com/mech-tools/share-media) module is installed and active, clicking an image or a video in a chat message opens its share selector instead of the built-in popout: the Gamemaster picks the mode (popout window, fullscreen, chat or scene) and the recipients (everyone or a selection). The loop and mute state of the clicked video is passed as the initial value of the share form. The popout dialog of this module stays the fallback for players, for worlds without Share Media and for any share call that fails, so the module keeps working on its own. Share Media shares images and videos only, so audio files keep playing inline from the chat message.

### Prerequisites

`Upload New Files` permission, if a user doesn't have it, they will get an warning every time they try to upload an image

![usage](./wiki/upload_permissions.png)

## Installation

It's always easiest to install modules from the in game add-on browser.

To install this module manually:

1. Inside the Foundry "Configuration and Setup" screen, click "Add-on Modules"
2. Click "Install Module"
3. In the "Manifest URL" field, paste the following url:
   `https://raw.githubusercontent.com/p4535992/foundryvtt-chat-media/master/src/module.json`
4. Click 'Install' and wait for installation to complete
5. Don't forget to enable the module in game using the "Manage Module" button

## Source structure

```text
src/
  module.json                 Package metadata and module identity
  module.js                   Styles and lifecycle entry point
  lang/
    en.json                   English strings under __MODULE_ID__
    it.json                   Italian strings under __MODULE_ID__
    pt-BR.json                Portuguese (Brazil) strings under __MODULE_ID__
    ru.json                   Russian strings under __MODULE_ID__
  styles/
    module.scss               Sass styles with injected $module-id
  templates/
    media-popout-dialog.hbs   Media popout dialog template
    module-settings.hbs       Reusable settings template
  assets/                     Module artwork and publisher media folders
  scripts/
    constants.js              Literal identity constants and derived paths
    api.js                    ModuleApi class and readiness contract
    module-registry.js        API attachment and guarded runtime socket alias
    settings.js               Module settings registration and access
    settings-reset.js         Settings reset helper
    handlebars-helpers.js     Module-scoped Handlebars helper registry
    logger.js                 Module-scoped diagnostics
    types.js                  Shared JSDoc typedefs
    wrappers.js               Optional libWrapper integration
    socket/                   Native query service and optional socketlib proxy
    hooks/                    init, setup, and ready registration
    applications/
      module-settings.js      ModuleSettingsApplication
    chat-media/
      settings.js             Media settings registration and access
      hooks.js                Chat media hook registration
      chat-log.js             Chat log integration
      ui.js                   Chat sidebar UI integration
      media-helper.js         Shared media helpers
      components/             chat-message, chat-resolver, chat-sidebar, loader, upload-area, upload-button
      processors/
        file-processor.js     Paste, drop, upload, and queue pipeline
        media-optimizer.js    WebP, WebM and OGG compression with safe fallbacks
      share-media/
        media-popout.js       Media popout dialog
        share-media-bridge.js Optional Share Media hand-off
      tools/                  Vendored browser tools, refreshed by npm run tools:update
      utils/                  Shared utility helpers
    lib/
      libwrapper-shim.js      Attributed optional fallback

build/                        Node.js development, build, and release scripts
tests/                        Built-in Node test runner suites
wiki/                         Configuration, development, runtime, and release guides
.github/workflows/            Checks and explicit publication workflows
CHANGELOG.md                  Dated version history
foundryconfig.example.json    Portable local configuration example
upstream.json                 Template file hashes and workflow action pins
vite.config.js                JavaScript Vite configuration
```

`src/` contains the authored runtime and resources. The package declares `main: "module.js"`; Foundry loads the generated entry listed in `src/module.json.esmodules`.

The scripts are split into two layers. The template layer (`api.js`, `module-registry.js`, `settings.js`, `settings-reset.js`, `handlebars-helpers.js`, `wrappers.js`, `socket/`, `hooks/`, `applications/`) is kept byte-comparable with `foundryvtt-module-template` and tracked in `upstream.json`; its only runtime consumer is the `getStatus` query registered in `socket/handlers.js`. The functional layer under `chat-media/` holds the chat commands, the upload pipeline, the media popout, and the optional Share Media hand-off. Change the functional layer for chat media behavior; treat the template layer as the shared public surface and compare it with `npm run upstream:check` before editing it.

## Development commands

Generate declarations from the annotated JavaScript sources with `npm run types`. Run `npm run types:check` to compile an example consumer and `npm run docs` to generate the searchable HTML API reference. Both checks run in `npm run check`. See [the development guide](wiki/development.md#types-and-api-documentation).

| Command                                                           | Purpose                                                              |
| ----------------------------------------------------------------- | -------------------------------------------------------------------- |
| `npm run dev`                                                     | Create one development build with source maps.                       |
| `npm run watch`                                                   | Rebuild while source and copied resources change.                    |
| `npm run hot`                                                     | Start Vite's local proxy to the running Foundry server.              |
| `npm run stage`                                                   | Create a staging build.                                              |
| `npm run build`                                                   | Create the production distribution.                                  |
| `npm run clean`                                                   | Clean managed build output while protecting live compendium data.    |
| `npm run tools:update`                                            | Refresh the vendored browser tools from `node_modules`.              |
| `npm run link`                                                    | Link the built module into the configured Foundry Data directory.    |
| `npm run foundry -- --version 14`                                 | Launch a configured Foundry installation.                            |
| `npm run rename-module -- --help`                                 | Show the identity-change options.                                    |
| `npm run lint`                                                    | Check JavaScript and JSON/source conventions.                        |
| `npm run format:check`                                            | Check formatting without changing files.                             |
| `npm run format`                                                  | Format project text files.                                           |
| `npm test`                                                        | Run behavioral tests with Node's built-in test runner.               |
| `npm run verify:package`                                          | Validate a built module and its manifest paths.                      |
| `npm run check`                                                   | Run lint, formatting, types, docs, tests, build, and package checks. |
| `npm run release:prepare -- --tag 14.1.0 --repository OWNER/REPO` | Prepare release assets for the given version.                        |
| `npm run upstream:check`                                          | Compare approved upstream files against the recorded baseline.       |

In hot mode, CSS can update without a page reload. JavaScript and other module resources use a full reload so lifecycle hooks and wrappers are not registered twice. Ordinary watch mode updates the output on disk; reload Foundry to load the rebuilt JavaScript.

### Formatting

The Prettier configuration uses a 120-character print width, four-space default indentation, and two spaces for JavaScript, JSON, and YAML. Parser overrides cover stylesheets, HTML, and Handlebars, and the file patterns include `.yaml`, `.mjs`, and `.cjs`.

EditorConfig uses the same indentation rules. Generated output, the npm lockfile, local configuration, and the attributed libWrapper fallback are excluded from formatting. Markdown documentation, including the changelog, is checked. Run `npm run format` before `npm run check` when you change project files.

### Changelog

Maintain [CHANGELOG.md](CHANGELOG.md) for module users. Record meaningful changes grouped into `Added`, `Changed`, `Deprecated`, `Removed`, `Fixed`, or `Security` as needed. Explain the user-visible result and include migration instructions when a change requires action.

Keep `src/module.json`, `package.json`, and `MODULE_VERSION` in `src/scripts/constants.js` synchronized for regular development. Before publishing, move the applicable changes into a dated heading for the release version you intend to enter, such as `## [14.1.0] - 2026-12-14`. Keep the newest version first. The release tag must match that changelog entry, but it does not have to match the source metadata versions. A prerelease such as `14.0.1-beta.1` needs its own dated entry.

## Distribution and release assets

A build produces the complete module beneath its ID:

```text
dist/
  chat-media/
    module.json
    module.js
    styles/
      module.css
    lang/
    templates/
    assets/
    wiki/
    LICENSE
    README.md
    CHANGELOG.md
```

Source code, local configuration, build tools, and development dependencies are not part of the installable package. See [releasing](wiki/releasing.md) for the release preparation and publication steps.

## Tracking template updates

The module follows the [Foundry VTT module template](https://github.com/p4535992/foundryvtt-module-template). Run `npm run upstream:check` to compare the approved shared files against the recorded baseline, and read [upstream](wiki/upstream.md) before merging template changes.

## Issues

To report a bug or request a feature, visit the project's [GitHub Issues page](https://github.com/p4535992/foundryvtt-chat-media/issues) and search for similar issues. If you don't find a match, select **New issue**.

## License

- **Project license.** [MIT License](LICENSE).
- **libWrapper shim (upstream reference).** If you add the compatibility shim, retain Rui Pinheiro's [MIT copyright and permission notice](https://github.com/ruipin/fvtt-lib-wrapper/blob/master/shim/LICENSE).
- **Separately installed libWrapper module.** [libWrapper](https://github.com/ruipin/fvtt-lib-wrapper) uses the [GNU Lesser General Public License, version 3](https://github.com/ruipin/fvtt-lib-wrapper/blob/master/LICENSE).
- **Foundry Virtual Tabletop.** The platform's [End User License Agreement](https://foundryvtt.com/article/license/) includes the Limited License for Package Development.

See **[Third-party notices](THIRD_PARTY_NOTICES.md)** for the upstream license references.

- **[Chat Images](https://github.com/bmarian/chat-images)**: [MIT](https://github.com/bmarian/chat-images/blob/main/LICENSE)
- **[Mediabunny](https://mediabunny.dev/)**: [MPL-2.0](https://github.com/Vanilagy/mediabunny/blob/main/LICENSE)

## Credits

- [bmarian](https://github.com/bmarian) for the module [Chat Images](https://github.com/bmarian/chat-images)
- nPocTo_4eJI for the original Russian translation, contributed by evsey9 in [#19](https://github.com/p4535992/foundryvtt-chat-media/pull/19).

## Acknowledgements

Bootstrapped with League of Extraordinary FoundryVTT Developers [foundry-vtt-types](https://github.com/League-of-Foundry-Developers/foundry-vtt-types).

The optional sharing hand-off targets the public API of [Share Media](https://github.com/mech-tools/share-media), which is not bundled with this module.
