# Development

Vite builds the JavaScript runtime into the ES module that Foundry loads. Node.js runs the development tools.

## README guidelines

Keep the [Chat Media README](../README.md) focused on installation, permissions, media commands, uploads, settings and support for GMs and players. When updating the module or importing template changes, keep the source layout, development commands, changelog conventions and release process here. Record release history in [CHANGELOG.md](../CHANGELOG.md).

## Local setup

Use Node.js from `.nvmrc` and the npm version in the `packageManager` field of `package.json`. From the repository root, install the locked dependencies.

```sh
nvm use
npm ci
```

In a local clone, `npm ci` enables the pre-commit hook that formats staged files with Prettier. Copy `foundryconfig.example.json` to `foundryconfig.json` and set your local paths.

Set `dataPath` to the **Data directory**, such as `/home/example/FoundryVTT/Data`, rather than the parent directory. The link command uses `Data/modules`; the launcher passes the parent to Foundry's `--dataPath` argument.

```json
{
    "dataPath": "/home/example/FoundryVTT/Data",
    "foundryUrl": "http://127.0.0.1:30000",
    "vitePort": 30001,
    "defaultVersion": "14",
    "versions": {
        "14": {
            "entry": "/home/example/foundryvtt-14/main.js",
            "args": []
        }
    }
}
```

`entry` must identify the actual Node entry point in your installation. The launcher uses the current Node executable by default. Add `executable` to select a different Node installation, or specify a desktop executable and omit `entry` to launch the desktop application. A version profile can provide its own `dataPath` to keep test worlds separate. The launcher passes arguments directly to the child process without a shell.

`foundryUrl` is the URL of the running Foundry server. It is used by the Vite proxy. `vitePort` is the local proxy port. These settings do not change Foundry's own listening port; configure Foundry or pass an appropriate argument in the version profile.

```sh
npm run dev
npm run link
npm run foundry -- --version 14
```

The first command builds the module. The second links `dist/<module-id>` into `Data/modules/<module-id>`. The third starts your configured Foundry installation. Enable the module in a development world.

On Windows, the link command creates a directory junction. Running it again with the same target is harmless. It refuses to replace a real directory or silently repoint an existing link.

## Rename a template copy

Preview the changes with `--dry-run` before applying them.

```sh
npm run rename-module -- --id my-module --title "My Module" --version 14.0.0 --description "My Foundry module." --repository example/my-module --dry-run
npm run rename-module -- --id my-module --title "My Module" --version 14.0.0 --description "My Foundry module." --repository example/my-module
```

The module id must begin with a lowercase letter and use lowercase letters, numbers, and hyphens. `--repository` accepts `owner/repository` or a GitHub HTTPS URL. If omitted, existing repository URLs are retained.

The command targets exactly `src/module.json`, `package.json`, and `src/scripts/constants.js`, plus generated name/version/license metadata at the root of `package-lock.json`. `--version` synchronizes the three versions and version-specific release URLs. Each identity constant must have exactly one exported string-literal declaration; computed or missing declarations fail before files are written.

Repository metadata changes only when `--repository` is supplied. The command preserves documentation, changelog history, upstream provenance, language source, styles, binary assets, pack data, and unrelated code. Language namespaces and CSS scoping follow the identity through the build. Review the three authored files and generated lock metadata, rebuild, and create the link for the new id. A release also needs its own manually curated changelog entry.

## Manifest defaults

The example module targets Foundry generation 14. `minimum`, `verified` and `maximum` are all `"14"`. The maximum prevents installation or activation on a later generation. When deriving a module, set verified compatibility according to your own runtime tests and review the upper limit on each Foundry upgrade.

Keep `esmodules` pointed at the bundled entry point. Empty `scripts`, `packs`, `packFolders` and `media` arrays provide places to add resources. `persistentStorage` is false until a module needs a persistent package storage directory. The manifest includes repository, README, license, bug tracker and changelog URLs.

## Project layout

| Source                          | Purpose                                                  | Built location                                    |
| ------------------------------- | -------------------------------------------------------- | ------------------------------------------------- |
| `src/module.json`               | Module identity, compatibility, and resource paths       | `dist/<module-id>/module.json`                    |
| `src/module.js`                 | Runtime entry point                                      | `dist/<module-id>/module.js`                      |
| `src/scripts/`                  | Hooks, settings, API, UI, and integrations               | Bundled into the entry or generated chunks        |
| `src/scripts/chat-media/tools/` | Vendored browser tools (mediabunny, jsquash)             | `dist/<module-id>/scripts/tools/`                 |
| `src/styles/module.scss`        | Module styles                                            | `dist/<module-id>/styles/module.css`              |
| `src/lang/`                     | Translation JSON                                         | `dist/<module-id>/lang/`                          |
| `src/templates/`                | Handlebars templates                                     | `dist/<module-id>/templates/`                     |
| `src/assets/`                   | Images and other static assets                           | `dist/<module-id>/assets/`                        |
| `packs-src/<pack-name>/`        | Optional compendium source JSON                          | Compiled separately into the manifest's pack path |
| `build/`                        | Development commands, Vite builds, and release packaging | Excluded from the module                          |
| `wiki/`                         | Development and runtime documentation                    | `dist/<module-id>/wiki/`                          |

The build copies static resources explicitly. It transforms the `__MODULE_ID__` language root structurally and shares that transformation with watch mode and the hot proxy; it does not perform text replacement inside translation values. Vite injects the validated module id as Sass `$module-id`. It does not expose the whole `src` directory as a public directory, and it does not copy JavaScript sources or pack source JSON into the distribution. README, CHANGELOG, and license notices are included.

Assets imported through JavaScript or styles are emitted under `scripts/generated-assets/`. This separate namespace keeps Vite-generated files safe when the static `assets/` directory is synchronized.

Keep runtime imports relative and use the `.js` extension. Read runtime identity from the literal exports in `src/scripts/constants.js`. Keep `MODULE_ID`, `MODULE_TITLE`, and `MODULE_VERSION` consistent with `src/module.json` and `package.json`. `build/identity.js` validates that three-file contract before generating resources.

## Vendored browser tools

`src/scripts/chat-media/tools/` holds one folder per browser tool, copied verbatim from `node_modules` instead of bundled into the entry. The build publishes the folder to `dist/<module-id>/scripts/tools/`, next to `module.js`, and the hot proxy serves the same path from the source folder. The runtime loads the files lazily with `new URL("./scripts/tools/<tool>/<file>", import.meta.url)`, so they never inflate `module.js` and are downloaded only when a conversion needs them.

| File                              | Source                                           | Purpose                                                          |
| --------------------------------- | ------------------------------------------------ | ---------------------------------------------------------------- |
| `mediabunny/mediabunny.min.js`    | `mediabunny` → `dist/bundles/mediabunny.min.mjs` | WebM and Ogg container work for video, audio and animated images |
| `mediabunny/mediabunny.LICENSE`   | `mediabunny` → `LICENSE`                         | Upstream MPL-2.0 notice                                          |
| `jsquash/converter.mjs`           | Authored in this repository                      | Adapter over the vendored libwebp build                          |
| `jsquash/meta.js`                 | `@jsquash/webp` → `meta.js`                      | Default encoder options required by the binding                  |
| `jsquash/codec/enc/webp_enc.js`   | `@jsquash/webp` → `codec/enc/webp_enc.js`        | Emscripten glue for the WebP encoder                             |
| `jsquash/codec/enc/webp_enc.wasm` | `@jsquash/webp` → `codec/enc/webp_enc.wasm`      | libwebp encoder binary                                           |
| `jsquash/jsquash.LICENSE`         | `@jsquash/webp` → `LICENSE`                      | Upstream Apache-2.0 notice                                       |
| `jsquash/webp.LICENSE`            | `@jsquash/webp` → `codec/LICENSE.codec.md`       | libwebp BSD-3 notice                                             |

`jsquash/converter.mjs` is the only authored file in the folder. The package entry point `@jsquash/webp/encode.js` imports the bare specifier `wasm-feature-detect`, which Foundry cannot resolve, so the adapter imports the vendored glue directly, merges the vendored `meta.js` defaults (the WebAssembly binding rejects partial option objects) and passes the binary it fetches from `./codec/enc/webp_enc.wasm`. It is used only when the browser cannot encode WebP natively, which keeps Chromium and the Electron client on the faster canvas encoder.

`npm run tools:update` refreshes every listed file from the version pinned in `package.json` and fails when `node_modules` disagrees with that pin. `npm run check` runs the same comparison read-only, so a stale copy fails the build. Never edit the vendored files by hand: change the dependency version, reinstall, and rerun the script.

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

The manifest’s `esmodules` field tells Foundry to load the generated `module.js` entry. The package declares `main: "module.js"`.

The files in `src/scripts/chat-media/` handle chat commands, uploads, popouts and the optional Share Media integration. Make changes to chat behavior there.

The shared API, registry, settings, helpers, wrappers, sockets, hooks and applications come from `foundryvtt-module-template`. The `getStatus` query lives in `socket/handlers.js`. Check the shared files against the hashes in `upstream.json` with `npm run upstream:check` before editing them.

## Development commands

Use the [build modes](#build-modes) guide for watch and hot reload behavior. The [types and API documentation](#types-and-api-documentation) section covers `npm run types`, `npm run types:check` and `npm run docs`.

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

### Formatting

The Prettier configuration uses a 120-character print width, four-space default indentation, and two spaces for JavaScript, JSON, and YAML. Parser overrides cover stylesheets, HTML, and Handlebars, and the file patterns include `.yaml`, `.mjs`, and `.cjs`.

EditorConfig uses the same indentation rules. Generated output, the npm lockfile, local configuration, and the attributed libWrapper fallback are excluded from formatting. Markdown documentation, including the changelog, is checked. Run `npm run format` before `npm run check` when you change project files.

## Build modes

| Command         | Behavior                                                                                    |
| --------------- | ------------------------------------------------------------------------------------------- |
| `npm run dev`   | One development build, source maps, readable JavaScript, and a development lock file        |
| `npm run watch` | Development build followed by JavaScript/style rebuilds and static-resource synchronization |
| `npm run hot`   | Local Vite proxy, CSS hot updates, and full-page reloads for runtime/static changes         |
| `npm run stage` | Compact local build with the development lock retained                                      |
| `npm run build` | Compact production build without the development lock                                       |
| `npm run clean` | Remove generated files for this module while preserving live compendium packs               |

`BUILD_MODE` is an explicit compile-time constant. Do not infer the configured build mode from `import.meta.env.DEV`: Vite's `--mode development` and `NODE_ENV` are separate settings.

### Watch mode

```sh
npm run watch
```

Vite rebuilds JavaScript and styles. A resource watcher also synchronizes new, changed, and deleted files in `src/lang`, `src/templates`, and `src/assets`, together with `src/module.json`. Reload Foundry after changes.

If you change the module id, stop the watcher, rebuild, and create the new link before restarting. A running watcher refuses to write a new identity into the old module directory.

### Hot mode

Build and link the module once, start Foundry, then run:

```sh
npm run hot
```

Open the Vite URL, normally `http://127.0.0.1:30001`, instead of the direct Foundry URL. Requests outside this module are proxied to Foundry, including its socket connection.

Styles update in place. Runtime JavaScript, manifest, translation, template, and asset changes reload the page. A full reload recreates the hooks and application state. The dev proxy serves a virtual module entry and stylesheet response, so it does not create dummy files in the repository root.

### Output ownership and custom destinations

Builds use `dist/<module-id>`. An ownership marker beside that directory identifies it as generated by this checkout. Cleanup refuses an existing nonempty directory without a matching marker, and it refuses an output directory that is itself a symbolic link.

To build elsewhere:

```sh
npm run build -- --out-root .local-build
```

This produces `.local-build/<module-id>`. Existing sibling directories are not cleaned. Every normal build preserves `packs/` inside its managed module directory, including changes made in Foundry. Release preparation uses a separate staging directory so those editable packs are not accidentally packaged.

## Optional compendium packs

The starter has no required packs. For each pack, add a manifest definition using a unique name and a path such as `packs/example`. Store its editable source JSON under `packs-src/example`. Use the JSON format produced by `unpack` and preserve the CLI’s `_key` fields and the Foundry document IDs.

```sh
npm run pack
npm run unpack
```

`pack` uses the official Foundry CLI to compile source JSON into `dist/<module-id>/packs/example`. `unpack` extracts the built pack back into its source directory, keeping diffs clean when only volatile metadata changed. Declared packs with missing input directories fail with a useful error; they are not silently skipped.

Both commands refuse to replace existing output unless you pass `--force`. Close the Foundry world using the pack before either operation. Unpack changes made in Foundry before rebuilding a pack from source.

```sh
npm run unpack -- --force
npm run pack -- --force
```

These are separate operations for different directions of work; run the one that corresponds to the content you want to preserve. For a newly created pack, make its initial content in Foundry, close the world, and unpack it to create the source JSON.

Use `--pack example` to select one declared pack by name; omitting it processes all declared packs. Both commands accept `--out-root` to target a different module build. Pack sources remain outside `src` and are excluded from the installed module.

## Types and API documentation

| Command               | Output                                                                                                                   |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `npm run types`       | Generate TypeScript declarations in `.generated/types/`.                                                                 |
| `npm run types:check` | Generate declarations and compile a strict consumer against them, including calls that should be rejected.               |
| `npm run docs`        | Generate the searchable TypeDoc reference at `.generated/reference/index.html`. Documentation warnings fail the command. |

Document JavaScript APIs with typed JSDoc. Use `@import` for type-only dependencies. Declaration generation uses `allowJs`, `declaration` and `emitDeclarationOnly`. TypeScript validates the emitted declarations and the example consumer in a separate strict pass. Vite produces the installable JavaScript. Generated types and HTML stay outside the distribution. After changing a public method, update its documentation and the example in `tests/types/`.

## Verification

```sh
npm run check
```

Install the locked dependencies with `npm ci` before running the checks. When packs are declared, `npm run check` compiles them from `packs-src/` in a temporary directory and verifies them together with the production build. Use `npm run verify:package` to validate the actual contents of an already built and packed installation. They exercise rename behavior with binary assets, cleanup ownership, symlink safety, resource watching, argument handling, and pack path/overwrite checks. Runtime tests verify module behavior using controlled Foundry substitutes. They do not replace a real Foundry smoke test.

After dependencies are installed, verify that both development and production builds contain every manifest resource. In Foundry 14, open the settings application, change the client debug setting, reload, and repeat as a player. Verify the API and socket paths, caller policies, per-user results, and runtime manifest serialization described in the runtime guide. Check that repeated open/close cycles do not add duplicate listeners. For hot mode, test a CSS change and a JavaScript change separately. If adding packs, perform a real CLI pack/unpack round trip with stable document ids before releasing content.

Run `npm run release:prepare -- --tag 14.1.0 --repository p4535992/foundryvtt-chat-media` for isolated preparation using an explicitly chosen version. The Create Release workflow requires that version as a manual input and validates the matching dated changelog entry; the three source identity versions must still agree with one another for development builds. See [releasing](releasing.md) for publication instructions. Preparing files locally does not publish a release or notify an external service.

## Changelog

Maintain [CHANGELOG.md](../CHANGELOG.md) for module users. Record meaningful changes grouped into `Added`, `Changed`, `Deprecated`, `Removed`, `Fixed`, or `Security` as needed. Explain the user-visible result and include migration instructions when a change requires action.

Keep `src/module.json`, `package.json`, and `MODULE_VERSION` in `src/scripts/constants.js` synchronized for regular development. Before publishing, move the applicable changes into a dated heading for the release version you intend to enter, such as `## [14.1.0] - 2026-12-14`. Keep the newest version first. The release tag must match that changelog entry, but it does not have to match the source metadata versions. A prerelease such as `14.0.1-beta.1` needs its own dated entry.

## Distribution and release assets

The build places the installable files under the module ID.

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

Source code, local configuration, build tools, and development dependencies are not part of the installable package. See [releasing](releasing.md) for the release preparation and publication steps.

## Tracking template updates

The module follows the [Foundry VTT module template](https://github.com/p4535992/foundryvtt-module-template). Run `npm run upstream:check` to compare the approved shared files against the recorded baseline, and read [upstream](upstream.md) before merging template changes.
