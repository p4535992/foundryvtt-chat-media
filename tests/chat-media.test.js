/**
 * Exercise the chat media parsing, queue and rendering helpers.
 * @module
 */

import assert from "node:assert/strict";
import test from "node:test";
import { ChatResolver } from "../src/scripts/chat-media/components/chat-resolver.js";
import { initChatMessage } from "../src/scripts/chat-media/components/chat-message.js";
import { getVideoType, isVideo } from "../src/scripts/chat-media/media-helper.js";
import { createUploadFolder } from "../src/scripts/chat-media/settings.js";
import {
  getImageQueue,
  isWithinUploadLimit,
  limitPayloadMedia,
  normalizeMediaSource,
  payloadCarriesMedia,
  processDropAndPasteImages,
  processFiles,
  removeAllFromQueue,
} from "../src/scripts/chat-media/processors/file-processor.js";
import MediaPopout from "../src/scripts/chat-media/share-media/media-popout.js";
import {
  canShareWithShareMedia,
  getShareMediaApi,
  shareWithShareMedia,
} from "../src/scripts/chat-media/share-media/share-media-bridge.js";
import {
  getFileExtension,
  isAnimatedWebp,
  optimizeAnimatedImageToWebM,
  optimizeAudioToOgg,
  optimizeMediaFile,
  optimizeVideoToWebM,
  replaceFileExtension,
  selectMediaStrategy,
} from "../src/scripts/chat-media/processors/media-optimizer.js";
import { i18n, randomString, userCanUpload } from "../src/scripts/chat-media/utils/utils.js";
import { MODULE_ID, MODULE_PATH } from "../src/scripts/constants.js";

/** Media settings used by the video rendering tests. */
const VIDEO_SETTINGS = {
  videoAutoplay: true,
  videoControls: false,
  videoLoop: false,
  videoMuted: true,
};

/**
 * Install the Foundry globals used by the chat media modules.
 * @param {{isGM?: boolean, settings?: Record<string, unknown>, permissions?: number[] | null, modules?: Map<string, object>}} [options]
 * @returns {{settings: Record<string, unknown>, warnings: string[]}}
 */
function installFoundry({ isGM = true, settings = {}, permissions = [1, 2], modules = new Map() } = {}) {
  const warnings = [];
  const values = { ...settings };
  globalThis.game = {
    user: { isGM, role: 1, viewedScene: "scene-1" },
    modules: { get: (id) => modules.get(id) },
    i18n: { localize: (key) => key },
    permissions: permissions ? { FILES_UPLOAD: permissions } : {},
    settings: {
      get(namespace, key) {
        assert.equal(namespace, MODULE_ID);
        return values[key];
      },
    },
  };
  globalThis.ui = { notifications: { warn: (message) => warnings.push(message) } };
  globalThis.CONST = { CHAT_MESSAGE_STYLES: { IC: 4 } };
  return { settings: values, warnings };
}

/** Remove the Foundry globals installed for a test. */
function clearFoundry() {
  delete globalThis.game;
  delete globalThis.ui;
  delete globalThis.CONST;
  delete globalThis.foundry;
  delete globalThis.document;
}

/**
 * Build a minimal sidebar stand-in for the DOM helpers.
 * @returns {{querySelector: () => null}}
 */
const fakeSidebar = () => ({ querySelector: () => null });

test("media sources are classified by extension, including query strings and fragments", () => {
  for (const source of ["clip.mp4", "CLIP.MP4", "clip.webm", "clip.m4v", "clip.ogv"]) {
    assert.equal(isVideo(source), true, source);
  }
  for (const source of ["clip.png", "clip", "https://cdn.example/clip", "clip.mp4.png"]) {
    assert.equal(isVideo(source), false, source);
  }
  assert.equal(isVideo("https://cdn.example/clip.mp4?token=abc"), true);
  assert.equal(isVideo("https://cdn.example/clip.mp4#t=10"), true);

  assert.equal(getVideoType("clip.webm"), "video/webm");
  assert.equal(getVideoType("clip.OGV"), "video/ogg");
  assert.equal(getVideoType("clip.mp4"), "video/mp4");
  assert.equal(getVideoType("clip.m4v"), "video/mp4");
});

test("chat commands are parsed into their command and argument groups", () => {
  const [imageCommand, imageMatch] = ChatResolver._parseChatMessage("cimage https://cdn.example/a.png a note");
  assert.equal(imageCommand, "cimage");
  assert.equal(imageMatch[1], "cimage ");
  assert.equal(imageMatch[2], "");
  assert.equal(imageMatch[3], "https://cdn.example/a.png a note");

  const [videoCommand, videoMatch] = ChatResolver._parseChatMessage("CVIDEO https://cdn.example/a.mp4");
  assert.equal(videoCommand, "cvideo");
  assert.equal(videoMatch[3], "https://cdn.example/a.mp4");

  assert.deepEqual(ChatResolver._parseChatMessage("plain message"), ["none", ["plain message", "", "plain message"]]);
  assert.equal(ChatResolver._parseChatMessage(""), "");
});

test("image commands render one element per unique supported source", (t) => {
  installFoundry();
  t.after(clearFoundry);

  const single = ChatResolver._processMessageImage("cimage https://cdn.example/a.png");
  assert.ok(single.includes('<div class="chat-media-image">'));
  assert.ok(single.includes('data-src="https://cdn.example/a.png"'));
  assert.ok(single.includes(`alt="${MODULE_ID}.unableToLoadImage"`));

  const duplicated = ChatResolver._processMessageImage("cimage https://cdn.example/a.png https://cdn.example/a.png");
  assert.equal(duplicated.split('<div class="chat-media-image">').length - 1, 1);

  const base64 = ChatResolver._processMessageImage("cimage data:image/png;base64,AAAA");
  assert.ok(base64.includes("data:image/png;base64,AAAA"));

  const quoted = ChatResolver._processMessageImage('cimage "https://cdn.example/b.png"');
  assert.ok(quoted.includes('data-src="https://cdn.example/b.png"'));

  assert.equal(ChatResolver._processMessageImage("hello world"), "hello world");
});

test("video commands render the configured playback attributes", (t) => {
  const { settings } = installFoundry({ settings: VIDEO_SETTINGS });
  t.after(clearFoundry);

  const first = ChatResolver._processMessageVideo("cvideo https://cdn.example/a.mp4");
  assert.ok(first.includes("<video"));
  assert.ok(first.includes(" autoplay"));
  assert.ok(first.includes(" muted"));
  assert.equal(first.includes(" loop"), false);
  assert.equal(first.includes(" controls"), false);
  assert.ok(first.includes('type="video/mp4"'));

  settings.videoAutoplay = false;
  settings.videoLoop = true;
  settings.videoMuted = false;
  settings.videoControls = true;

  const second = ChatResolver._processMessageVideo("cvideo https://cdn.example/a.webm");
  assert.equal(second.includes(" autoplay"), false);
  assert.equal(second.includes(" muted"), false);
  assert.ok(second.includes(" loop"));
  assert.ok(second.includes(" controls"));
  assert.ok(second.includes('type="video/webm"'));
});

test("the chat command hook records the media flags for GM users", (t) => {
  installFoundry();
  t.after(clearFoundry);

  const chatData = {};
  const handled = ChatResolver.onChatMessage(null, "cimage https://cdn.example/a.png hello\nworld", chatData);

  assert.equal(handled, true);
  assert.deepEqual(chatData.flags[MODULE_ID], { subType: 0 });
  assert.equal(chatData.style, 4);
  assert.deepEqual(chatData.speaker, { alias: "", scene: "scene-1" });
  assert.equal(chatData.content, "https://cdn.example/a.png hello<br>world");
});

test("players and unknown commands leave the message data untouched", (t) => {
  installFoundry({ isGM: false });
  t.after(clearFoundry);

  const playerData = {};
  assert.equal(ChatResolver.onChatMessage(null, "cimage https://cdn.example/a.png", playerData), true);
  assert.equal(playerData.flags, undefined);
  assert.equal(playerData.style, undefined);

  globalThis.game.user.isGM = true;
  const plainData = {};
  assert.equal(ChatResolver.onChatMessage(null, "hello there", plainData), true);
  assert.equal(plainData.flags, undefined);
  assert.equal(plainData.style, undefined);
});

test("pre-create rewrites the message content for the media sub-types", (t) => {
  installFoundry({ settings: VIDEO_SETTINGS });
  t.after(clearFoundry);

  const imageMessage = { content: "cimage https://cdn.example/a.png", _source: {} };
  const imageOptions = {};
  const imageContent = ChatResolver.onPreCreateChatMessage(
    imageMessage,
    { content: "cimage https://cdn.example/a.png", flags: { [MODULE_ID]: { subType: 0 } } },
    imageOptions,
  );
  assert.ok(imageContent.includes('<div class="chat-media-image">'));
  assert.equal(imageMessage.content, imageContent);
  assert.equal(imageMessage._source.content, imageContent);
  assert.equal(imageOptions.chatBubble, false);

  const videoMessage = { content: "cvideo https://cdn.example/a.mp4", _source: {} };
  const videoContent = ChatResolver.onPreCreateChatMessage(
    videoMessage,
    { content: "cvideo https://cdn.example/a.mp4", flags: { [MODULE_ID]: { subType: 1 } } },
    {},
  );
  assert.ok(videoContent.includes("<video"));

  assert.equal(ChatResolver.onPreCreateChatMessage({}, undefined, {}), undefined);
  assert.equal(ChatResolver.onPreCreateChatMessage({}, "plain", {}), "plain");
  assert.equal(ChatResolver.onPreCreateChatMessage({}, { content: "plain" }, {}), "plain");
});

test("render hooks mark media messages with the shared class", (t) => {
  installFoundry();
  t.after(clearFoundry);

  const added = [];
  const html = { classList: { add: (className) => added.push(className) } };
  ChatResolver.onRenderChatMessageHTML(null, html, { message: { flags: { [MODULE_ID]: { subType: 0 } } } });
  ChatResolver.onRenderChatMessageHTML(null, html, { message: { flags: { [MODULE_ID]: { subType: 1 } } } });
  assert.deepEqual(added, ["chat-media-image", "chat-media-image"]);

  const untouched = [];
  ChatResolver.onRenderChatMessageHTML(
    null,
    { classList: { add: (name) => untouched.push(name) } },
    { message: { flags: {} } },
  );
  assert.deepEqual(untouched, []);
});

test("the popout class stays importable without a Foundry runtime and detects videos", () => {
  assert.equal(MediaPopout.PARTS.popout.template, `${MODULE_PATH}/templates/media-popout-dialog.hbs`);
  assert.equal(new MediaPopout("https://cdn.example/a.mp4").video, true);
  assert.equal(new MediaPopout("https://cdn.example/a.png").video, false);
});

test("chat message clicks are ignored when Foundry provides no image popout", () => {
  const listeners = [];
  const image = {
    dataset: { src: "https://cdn.example/a.png" },
    src: "https://cdn.example/a.png",
    addEventListener: (type, listener) => listeners.push({ listener, type }),
  };
  const html = { querySelectorAll: (selector) => (selector === ".chat-media-image img" ? [image] : []) };

  initChatMessage(html);

  assert.deepEqual(
    listeners.map((entry) => entry.type),
    ["click", "error"],
  );
  listeners[0].listener({ currentTarget: { dataset: { src: "https://cdn.example/a.png" } } });
});

test("Share Media takes over the sharing of chat media for Gamemasters", async (t) => {
  const shares = [];
  const api = { share: (src, settings) => shares.push({ src, settings }) };
  installFoundry({ modules: new Map([["share-media", { active: true, api }]]) });
  t.after(clearFoundry);

  let popouts = 0;
  globalThis.foundry = {
    applications: {
      apps: {
        ImagePopout: class {
          constructor() {
            popouts += 1;
          }
          render() {}
        },
      },
    },
  };
  globalThis.document = { fullscreenElement: null };

  assert.equal(getShareMediaApi(), api);
  assert.equal(canShareWithShareMedia(), true);

  const imageListeners = [];
  const image = {
    dataset: { src: "https://cdn.example/a.png" },
    addEventListener: (type, listener) => imageListeners.push({ listener, type }),
  };
  const videoListeners = [];
  const video = {
    dataset: { src: "https://cdn.example/a.mp4" },
    loop: true,
    muted: false,
    addEventListener: (type, listener) => videoListeners.push({ listener, type }),
    getBoundingClientRect: () => ({ height: 100, left: 0, top: 0, width: 200 }),
    hasAttribute: () => false,
  };
  const html = {
    querySelectorAll: (selector) => {
      if (selector === ".chat-media-image img") return [image];
      if (selector === ".chat-media-image video") return [video];
      return [];
    },
  };

  initChatMessage(html);

  imageListeners[0].listener({ currentTarget: image });
  assert.deepEqual(shares, [{ src: "https://cdn.example/a.png", settings: {} }]);
  assert.equal(popouts, 0);

  videoListeners[0].listener({
    clientX: 10,
    clientY: 10,
    currentTarget: video,
    preventDefault: () => {},
    stopPropagation: () => {},
  });
  await new Promise((resolve) => setTimeout(resolve, 350));

  assert.deepEqual(shares[1], { src: "https://cdn.example/a.mp4", settings: { loop: true, mute: false } });
  assert.equal(popouts, 0);
});

test("players keep the built-in popout when Share Media is installed", (t) => {
  const shares = [];
  const api = { share: (src) => shares.push(src) };
  installFoundry({ isGM: false, modules: new Map([["share-media", { active: true, api }]]) });
  t.after(clearFoundry);

  let popouts = 0;
  globalThis.foundry = {
    applications: {
      apps: {
        ImagePopout: class {
          constructor() {
            popouts += 1;
          }
          render() {}
        },
      },
    },
  };

  assert.equal(getShareMediaApi(), api);
  assert.equal(canShareWithShareMedia(), false);

  const listeners = [];
  const image = {
    dataset: { src: "https://cdn.example/a.png" },
    addEventListener: (type, listener) => listeners.push(listener),
  };
  initChatMessage({
    querySelectorAll: (selector) => (selector === ".chat-media-image img" ? [image] : []),
  });

  listeners[0]({ currentTarget: image });

  assert.deepEqual(shares, []);
  assert.equal(popouts, 1);
});

test("Share Media is ignored when it is inactive or cannot share", (t) => {
  installFoundry({ modules: new Map([["share-media", { active: false, api: { share: () => {} } }]]) });
  t.after(clearFoundry);

  assert.equal(getShareMediaApi(), undefined);
  assert.equal(canShareWithShareMedia(), false);
  assert.equal(shareWithShareMedia("https://cdn.example/a.png"), false);
});

test("a failing Share Media call falls back to the built-in popout", (t) => {
  const api = {
    share: () => {
      throw new Error("share selector unavailable");
    },
  };
  installFoundry({ modules: new Map([["share-media", { active: true, api }]]) });
  t.after(clearFoundry);

  assert.equal(canShareWithShareMedia(), true);
  assert.equal(shareWithShareMedia("https://cdn.example/a.png"), false);
  assert.equal(shareWithShareMedia(""), false);
});

test("a module without an API is not treated as Share Media", (t) => {
  installFoundry({ modules: new Map([["share-media", { active: true }]]) });
  t.after(clearFoundry);

  assert.equal(getShareMediaApi(), undefined);
  assert.equal(canShareWithShareMedia(), false);
});

test("unsupported files are skipped without touching the browser file reader", (t) => {
  installFoundry();
  const warnings = [];
  const originalWarn = console.warn;
  console.warn = (...values) => warnings.push(values.join(" "));
  t.after(() => {
    console.warn = originalWarn;
    clearFoundry();
  });

  processFiles([{ name: "notes.txt", type: "text/plain" }], fakeSidebar());

  assert.equal(warnings.length, 1);
  assert.ok(warnings[0].includes("notes.txt"));
  assert.deepEqual(getImageQueue(), []);
});

test("paste and drop payloads degrade safely without a DOM parser", async (t) => {
  installFoundry();
  t.after(clearFoundry);
  const sidebar = fakeSidebar();

  assert.equal(await processDropAndPasteImages(null, sidebar), undefined);
  assert.equal(
    await processDropAndPasteImages({ getData: () => '<img src="https://static.wikia.example/a.png">' }, sidebar),
    undefined,
  );
  assert.equal(await processDropAndPasteImages({ getData: () => "", items: [] }, sidebar), undefined);
});

test("a paste or drop queues a single media at a time", () => {
  const first = { name: "first.png", type: "image/png" };
  const second = { name: "second.png", type: "image/png" };
  const files = [first, second];

  assert.deepEqual(limitPayloadMedia(files), [first]);
  assert.equal(files.length, 2);
  assert.deepEqual(limitPayloadMedia(["https://cdn.example/a.png", "https://cdn.example/b.png"]), [
    "https://cdn.example/a.png",
  ]);
  assert.deepEqual(limitPayloadMedia([]), []);
});

test("a paste or drop payload is claimed only when it carries media", () => {
  const image = { name: "shot.png", type: "image/png" };

  assert.equal(payloadCarriesMedia(null), false);
  assert.equal(payloadCarriesMedia({ getData: () => "", items: [] }), false);
  assert.equal(payloadCarriesMedia({ files: [image], items: [] }), true);
  assert.equal(
    payloadCarriesMedia({ files: [], items: [{ kind: "file", type: "image/png", getAsFile: () => image }] }),
    true,
  );
  assert.equal(
    payloadCarriesMedia({ files: [], items: [{ kind: "string", type: "text/plain", getAsFile: () => null }] }),
    false,
  );
  assert.equal(payloadCarriesMedia({ files: [{ name: "notes.txt", type: "text/plain" }], items: [] }), false);
});

test("an image-only rich paste is claimed while a paste with text stays with the editor", (t) => {
  const originalParser = globalThis.DOMParser;
  // The module caches its parser, so this stub also serves the payload tests that follow.
  globalThis.DOMParser = class {
    parseFromString(html) {
      const images = [...html.matchAll(/<img[^>]*src="([^"]+)"/giu)].map((match) => ({ src: match[1] }));
      return {
        body: {
          querySelector: (selector) => (selector === "img" && images.length ? {} : null),
          textContent: html.replace(/<[^>]*>/gu, ""),
        },
        querySelectorAll: () => images,
      };
    }
  };
  t.after(() => {
    globalThis.DOMParser = originalParser;
  });

  assert.equal(payloadCarriesMedia({ getData: () => '<img src="https://cdn.example/a.png">' }), true);
  assert.equal(payloadCarriesMedia({ getData: () => "<p>Look at this</p>" }), false);
  assert.equal(payloadCarriesMedia({ getData: () => '<p>Look</p><img src="https://cdn.example/a.png">' }), false);
});

test("a same-origin absolute media source becomes a portable path", (t) => {
  const originalLocation = globalThis.location;
  globalThis.location = { origin: "http://localhost:30000" };
  t.after(() => {
    if (originalLocation === undefined) delete globalThis.location;
    else globalThis.location = originalLocation;
  });

  assert.equal(
    normalizeMediaSource("http://localhost:30000/worlds/w/chat-media/a.webp"),
    "/worlds/w/chat-media/a.webp",
  );
  assert.equal(normalizeMediaSource("http://localhost:30000/worlds/w/a.png?v=2"), "/worlds/w/a.png?v=2");
  assert.equal(normalizeMediaSource("https://cdn.example/a.png"), "https://cdn.example/a.png");
  assert.equal(normalizeMediaSource("worlds/w/a.webp"), "worlds/w/a.webp");
  assert.equal(normalizeMediaSource("data:image/png;base64,AAAA"), "data:image/png;base64,AAAA");
  assert.equal(normalizeMediaSource("blob:http://localhost:30000/uuid"), "blob:http://localhost:30000/uuid");
  assert.equal(normalizeMediaSource(""), "");
});

test("the upload limit accepts smaller media and disables itself at zero", () => {
  const fiveMegabytes = 5 * 1024 * 1024;

  assert.equal(isWithinUploadLimit(1024, fiveMegabytes), true);
  assert.equal(isWithinUploadLimit(fiveMegabytes, fiveMegabytes), true);
  assert.equal(isWithinUploadLimit(fiveMegabytes + 1, fiveMegabytes), false);
  assert.equal(isWithinUploadLimit(Number.MAX_SAFE_INTEGER, 0), true);
});

test("the upload queue starts empty and clears through the sidebar helpers", () => {
  assert.deepEqual(getImageQueue(), []);
  removeAllFromQueue(fakeSidebar());
  assert.deepEqual(getImageQueue(), []);
});

test("random identifiers are unique lowercase tokens", () => {
  const identifiers = new Set();
  for (let index = 0; index < 100; index++) {
    const identifier = randomString();
    assert.match(identifier, /^[a-z0-9]+$/u);
    assert.ok(identifier.length > 0 && identifier.length <= 26);
    identifiers.add(identifier);
  }
  assert.equal(identifiers.size, 100);
});

test("upload permission checks follow the Foundry role list and warn once", (t) => {
  const { warnings } = installFoundry({ permissions: [1, 2] });
  t.after(clearFoundry);

  assert.equal(userCanUpload(), true);
  assert.deepEqual(warnings, []);

  globalThis.game.user.role = 3;
  assert.equal(userCanUpload(), false);
  assert.equal(warnings.length, 1);
  assert.equal(warnings[0], `${MODULE_ID}.uploadPermissions`);

  assert.equal(userCanUpload(true), false);
  assert.equal(warnings.length, 1);

  globalThis.game.permissions = {};
  assert.equal(userCanUpload(), false);
  assert.equal(warnings.length, 2);

  assert.equal(i18n("uploadPermissions"), `${MODULE_ID}.uploadPermissions`);
});

test("the upload folder is only created by a client allowed to upload", async (t) => {
  installFoundry({ permissions: [1, 2], settings: { uploadLocation: "uploaded-chat-media" } });
  t.after(clearFoundry);
  const calls = { browse: 0, create: 0 };
  globalThis.foundry = {
    applications: {
      apps: {
        FilePicker: {
          implementation: {
            async browse() {
              calls.browse += 1;
              return { target: "." };
            },
            async createDirectory() {
              calls.create += 1;
            },
          },
        },
      },
    },
  };

  globalThis.game.user.role = 3;
  await createUploadFolder();
  assert.deepEqual(calls, { browse: 0, create: 0 });

  globalThis.game.user.role = 1;
  await createUploadFolder();
  assert.deepEqual(calls, { browse: 1, create: 1 });
});

test("a failing upload folder creation is logged instead of breaking the ready hook", async (t) => {
  installFoundry({ permissions: [1, 2], settings: { uploadLocation: "uploaded-chat-media" } });
  t.after(clearFoundry);
  const warnings = [];
  const originalWarn = console.warn;
  console.warn = (...values) => warnings.push(values.join(" "));
  t.after(() => {
    console.warn = originalWarn;
  });
  const denied = new Error("You do not have permission to browse the host file system!");
  globalThis.foundry = {
    applications: {
      apps: {
        FilePicker: {
          implementation: {
            async browse() {
              throw denied;
            },
            async createDirectory() {
              throw denied;
            },
          },
        },
      },
    },
  };

  await createUploadFolder();
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /upload folder could not be created/u);
});

test("file extensions are read and replaced case-insensitively", () => {
  assert.equal(getFileExtension("Map.Of.The.World.PNG"), ".png");
  assert.equal(getFileExtension("clip.WEBM"), ".webm");
  assert.equal(getFileExtension("no-extension"), "");
  assert.equal(getFileExtension(undefined), "");

  assert.equal(replaceFileExtension("Map.PNG", ".webp"), "Map.webp");
  assert.equal(replaceFileExtension("clip.mp4", ".webm"), "clip.webm");
  assert.equal(replaceFileExtension("no-extension", ".webp"), "no-extension.webp");
  assert.equal(replaceFileExtension("", ".webp"), "media.webp");
});

test("queued media is routed to the WebP, WebM, Ogg or passthrough strategy", () => {
  for (const name of ["a.png", "a.jpg", "a.jpeg", "a.bmp", "a.avif", "a.webp", "a.ico", "a.jfif"]) {
    assert.equal(selectMediaStrategy({ name, type: "" }), "image", name);
  }

  for (const name of ["a.mp4", "a.m4v", "a.webm", "a.ogv", "a.mov", "a.mkv", "a.ts", "a.mts", "a.m2ts", "a.3gp"]) {
    assert.equal(selectMediaStrategy({ name, type: "" }), "video", name);
  }

  for (const name of ["a.mp3", "a.wav", "a.ogg", "a.oga", "a.opus", "a.flac", "a.m4a", "a.aac", "a.weba"]) {
    assert.equal(selectMediaStrategy({ name, type: "" }), "audio", name);
  }

  for (const name of ["a.gif", "a.apng", "a.svg", "a.tiff"]) {
    assert.equal(selectMediaStrategy({ name, type: "" }), "passthrough", name);
  }

  // Animated images only leave the passthrough path when the setting is enabled.
  for (const name of ["a.gif", "a.apng"]) {
    assert.equal(selectMediaStrategy({ name, type: "" }, { gifToVideo: true }), "animation", name);
  }

  assert.equal(selectMediaStrategy({ name: "a.svg", type: "" }, { gifToVideo: true }), "passthrough");
  assert.equal(selectMediaStrategy({ name: "a.png", type: "" }, { gifToVideo: true }), "image");
  assert.equal(selectMediaStrategy({ name: "a.tif", type: "" }), "passthrough");
  assert.equal(selectMediaStrategy({ name: "a.txt", type: "text/plain" }), "passthrough");
  assert.equal(selectMediaStrategy({}), "passthrough");
  assert.equal(selectMediaStrategy(undefined), "passthrough");
});

test("pasted blobs without an extension fall back to their MIME type", () => {
  assert.equal(selectMediaStrategy({ name: "blob", type: "image/png" }), "image");
  assert.equal(selectMediaStrategy({ name: "blob", type: "video/mp4" }), "video");
  assert.equal(selectMediaStrategy({ name: "blob", type: "video/quicktime" }), "video");
  assert.equal(selectMediaStrategy({ name: "blob", type: "video/x-matroska" }), "video");
  assert.equal(selectMediaStrategy({ name: "blob", type: "audio/mpeg" }), "audio");
  assert.equal(selectMediaStrategy({ name: "blob", type: "audio/wav" }), "audio");
  assert.equal(selectMediaStrategy({ name: "blob", type: "audio/ogg" }), "audio");
  assert.equal(selectMediaStrategy({ name: "blob", type: "audio/webm" }), "audio");
  // The MIME type wins over the extension for the containers shared by audio and video.
  assert.equal(selectMediaStrategy({ name: "song.webm", type: "audio/webm" }), "audio");
  assert.equal(selectMediaStrategy({ name: "clip.ogv", type: "video/ogg" }), "video");
  assert.equal(selectMediaStrategy({ name: "clip.webm", type: "" }), "video");
  assert.equal(selectMediaStrategy({ name: "blob", type: "image/gif" }), "passthrough");
  assert.equal(selectMediaStrategy({ name: "blob", type: "image/gif" }, { gifToVideo: true }), "animation");
  assert.equal(selectMediaStrategy({ name: "blob", type: "image/apng" }, { gifToVideo: true }), "animation");
  assert.equal(selectMediaStrategy({ name: "blob", type: "image/svg+xml" }), "passthrough");
});

/**
 * Build a WebP header whose `VP8X` chunk carries the requested animation flag.
 * @param {{animated?: boolean, chunkId?: string}} [options]
 * @returns {Uint8Array}
 */
const webpHeader = ({ animated = false, chunkId = "VP8X" } = {}) => {
  const bytes = new Uint8Array(21);
  bytes.set(new TextEncoder().encode("RIFF"), 0);
  bytes.set(new TextEncoder().encode("WEBP"), 8);
  bytes.set(new TextEncoder().encode(chunkId), 12);
  bytes[20] = animated ? 0x02 : 0x00;
  return bytes;
};

test("animated WebP files are detected from the VP8X animation flag", async () => {
  assert.equal(await isAnimatedWebp(new File([webpHeader({ animated: true })], "loop.webp")), true);
  assert.equal(await isAnimatedWebp(new File([webpHeader()], "still.webp")), false);
  // A simple lossy WebP starts with a `VP8 ` chunk and has no flags at all.
  assert.equal(await isAnimatedWebp(new File([webpHeader({ chunkId: "VP8 " })], "lossy.webp")), false);
  assert.equal(await isAnimatedWebp(new File([new Uint8Array(8)], "short.webp")), false);
  assert.equal(await isAnimatedWebp(new File([webpHeader({ animated: true })], "map.png")), false);
  assert.equal(await isAnimatedWebp({ name: "loop.webp", type: "image/webp" }), false);
  assert.equal(await isAnimatedWebp(undefined), false);
});

test("animated WebP keeps its frames unless the animation setting is enabled", async (t) => {
  const warnings = [];
  const originalWarn = console.warn;
  console.warn = (...values) => warnings.push(values.join(" "));
  t.after(() => {
    console.warn = originalWarn;
  });

  const animated = new File([webpHeader({ animated: true })], "loop.webp", { type: "image/webp" });
  assert.equal(await optimizeMediaFile(animated), animated);

  // With the setting on it takes the animation path, which degrades to the original in Node.
  assert.equal(await optimizeMediaFile(animated, { gifToVideo: true }), animated);
  assert.ok(warnings.some((warning) => warning.includes("loop.webp")));
});

test("compression failures keep the original file and never reject", async (t) => {
  const warnings = [];
  const originalWarn = console.warn;
  console.warn = (...values) => warnings.push(values.join(" "));
  t.after(() => {
    console.warn = originalWarn;
  });

  const passthrough = { name: "anim.gif", size: 2048, type: "image/gif" };
  assert.equal(await optimizeMediaFile(passthrough), passthrough);

  const video = { name: "clip.mp4", size: 2048, type: "video/mp4" };
  assert.equal(await optimizeVideoToWebM(video), video);
  assert.ok(warnings.some((warning) => warning.includes("clip.mp4")));

  // Without a browser decoder the image path fails and the original file survives.
  const image = { name: "map.png", size: 2048, type: "image/png" };
  assert.equal(await optimizeMediaFile(image), image);

  // The animated path degrades to the original file when WebCodecs is missing.
  const animation = { name: "loop.gif", size: 2048, type: "image/gif" };
  assert.equal(await optimizeAnimatedImageToWebM(animation), animation);
  assert.equal(await optimizeMediaFile(animation, { gifToVideo: true }), animation);
  assert.ok(warnings.some((warning) => warning.includes("loop.gif")));

  // Audio keeps the original file when the browser cannot encode Ogg Opus.
  const audio = { name: "voice.mp3", size: 2048, type: "audio/mpeg" };
  assert.equal(await optimizeAudioToOgg(audio), audio);
  assert.equal(await optimizeMediaFile(audio), audio);
  assert.ok(warnings.some((warning) => warning.includes("voice.mp3")));
});

test("audio keeps its container when the browser cannot play Ogg", async (t) => {
  const warnings = [];
  const originalWarn = console.warn;
  console.warn = (...values) => warnings.push(values.join(" "));
  // A browser with WebCodecs but without Ogg playback, like Safari.
  globalThis.AudioEncoder = class AudioEncoderStub {};
  globalThis.document = { createElement: () => ({ canPlayType: () => "" }) };
  t.after(() => {
    console.warn = originalWarn;
    delete globalThis.AudioEncoder;
    delete globalThis.document;
  });

  const audio = { name: "voice.m4a", size: 2048, type: "audio/mp4" };
  assert.equal(await optimizeAudioToOgg(audio), audio);
  assert.equal(await optimizeMediaFile(audio), audio);
  assert.ok(warnings.some((warning) => warning.includes("voice.m4a")));
});
