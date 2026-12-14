/**
 * Exercise the chat media initialization guards with a minimal DOM stand-in.
 * @module
 */

import assert from "node:assert/strict";
import test from "node:test";
import { initChatSidebar } from "../src/scripts/chat-media/components/chat-sidebar.js";
import { initUploadArea } from "../src/scripts/chat-media/components/upload-area.js";
import {
  getImageQueue,
  processDropAndPasteImages,
  removeAllFromQueue,
} from "../src/scripts/chat-media/processors/file-processor.js";
import { initializeChatMediaUi } from "../src/scripts/chat-media/ui.js";
import { MODULE_ID } from "../src/scripts/constants.js";

/**
 * Check whether an element matches one simple selector token.
 * @param {any} element
 * @param {string} token
 * @returns {boolean}
 */
function matchesToken(element, token) {
  if (token.startsWith("#")) return element.id === token.slice(1);
  if (token.startsWith(".")) return String(element.className).split(/\s+/u).includes(token.slice(1));
  return element.tagName === token.toUpperCase();
}

/**
 * List every descendant of an element.
 * @param {any} element
 * @returns {any[]}
 */
function descendants(element) {
  return element.children.flatMap((child) => [child, ...descendants(child)]);
}

/**
 * Resolve a descendant selector, supporting the space-separated form used by the module.
 * @param {any} root
 * @param {string} selector
 * @returns {any | null}
 */
function findIn(root, selector) {
  let current = [root];

  for (const token of selector.trim().split(/\s+/u)) {
    const next = [];
    for (const node of current) {
      for (const candidate of descendants(node)) {
        if (matchesToken(candidate, token) && !next.includes(candidate)) next.push(candidate);
      }
    }
    current = next;
    if (!current.length) return null;
  }

  return current[0] ?? null;
}

/**
 * Create a DOM element stand-in that records children, listeners and attributes.
 * @param {string} tagName
 * @returns {any}
 */
function createElement(tagName) {
  const classes = new Set();

  const element = {
    tagName: tagName.toUpperCase(),
    id: "",
    dataset: {},
    attributes: {},
    children: [],
    listeners: [],
    insertedBefore: [],
    removed: false,
    clicked: 0,
    focused: false,
    scrollLeft: 0,
    get className() {
      return [...classes].join(" ");
    },
    set className(value) {
      classes.clear();
      for (const name of String(value).split(/\s+/u)) {
        if (name) classes.add(name);
      }
    },
    classList: {
      add: (...names) => names.forEach((name) => classes.add(name)),
      remove: (...names) => names.forEach((name) => classes.delete(name)),
      contains: (name) => classes.has(name),
    },
    append: (...nodes) => {
      for (const node of nodes) {
        node.parent = element;
        element.children.push(node);
      }
    },
    before: (node) => {
      element.insertedBefore.push(node);
      node.parent = element.parent ?? null;
      const siblings = element.parent?.children;
      if (!siblings) return;
      const index = siblings.indexOf(element);
      siblings.splice(index < 0 ? siblings.length : index, 0, node);
    },
    closest: (selector) => {
      let node = element.parent ?? null;
      while (node) {
        if (matchesToken(node, selector)) return node;
        node = node.parent ?? null;
      }
      return null;
    },
    remove: () => {
      element.removed = true;
    },
    addEventListener: (type, handler) => element.listeners.push({ type, handler }),
    setAttribute: (name, value) => {
      element.attributes[name] = value;
    },
    removeAttribute: (name) => {
      delete element.attributes[name];
    },
    click: () => {
      element.clicked += 1;
    },
    focus: () => {
      element.focused = true;
    },
    querySelector: (selector) => findIn(element, selector),
    querySelectorAll: (selector) => descendants(element).filter((candidate) => matchesToken(candidate, selector)),
  };

  return element;
}

/**
 * Install a fake sidebar, document, Hooks, and Foundry globals.
 * @returns {{chatMessage: any, controls: any, hooks: string[], sidebar: any}}
 */
function installChatDom() {
  const hooks = [];
  const chatMessage = createElement("prose-mirror");
  chatMessage.id = "chat-message";
  const controls = createElement("div");
  controls.className = "control-buttons";
  const chatControls = createElement("div");
  chatControls.id = "chat-controls";
  chatControls.append(controls);
  const sidebar = createElement("section");
  sidebar.id = "sidebar";
  sidebar.append(chatControls);
  sidebar.append(chatMessage);

  globalThis.document = {
    createElement,
    querySelector: (selector) => (selector === "#chat-message" ? chatMessage : null),
  };
  globalThis.Hooks = { on: (name) => hooks.push(name) };
  globalThis.game = {
    user: { isGM: true, role: 1, viewedScene: "scene-1" },
    i18n: { localize: (key) => key },
    permissions: { FILES_UPLOAD: [1, 2] },
    settings: { get: (namespace, key) => (namespace === MODULE_ID && key === "uploadButton" ? true : undefined) },
  };
  globalThis.ui = { notifications: { warn: () => {} } };

  return { chatMessage, controls, hooks, sidebar };
}

/** Remove the globals installed for a test. */
function clearChatDom() {
  delete globalThis.document;
  delete globalThis.Hooks;
  delete globalThis.game;
  delete globalThis.ui;
}

test("the message hook is registered once even when the sidebar helper runs again", (t) => {
  const { hooks, sidebar } = installChatDom();
  t.after(clearChatDom);

  initChatSidebar(sidebar);
  initChatSidebar(sidebar);

  assert.equal(hooks.filter((name) => name === "preCreateChatMessage").length, 1);
});

test("the upload area is inserted once even when the sidebar is prepared again", (t) => {
  const { chatMessage, sidebar } = installChatDom();
  t.after(clearChatDom);

  initUploadArea(sidebar);
  initUploadArea(sidebar);

  const inserted = chatMessage.insertedBefore.filter((node) => node.id === "chat-media-chat-upload-area");
  assert.equal(inserted.length, 1);
});

test("the chat controls initialize once per client", (t) => {
  const { chatMessage, controls, sidebar } = installChatDom();
  t.after(clearChatDom);

  initializeChatMediaUi();
  const listenersAfterFirstRender = chatMessage.listeners.length;
  const controlsAfterFirstRender = controls.children.length;
  initializeChatMediaUi();

  assert.equal(chatMessage.listeners.length, listenersAfterFirstRender);
  assert.equal(controls.children.length, controlsAfterFirstRender);
  assert.equal(chatMessage.insertedBefore.filter((node) => node.id === "chat-media-chat-upload-area").length, 1);
  assert.equal(
    controls.children.some((child) => child.id === "chat-media-upload-image"),
    true,
  );
  assert.equal(
    controls.children.some((child) => child.id === "chat-media-upload-image-hidden-input"),
    true,
  );
  assert.equal(chatMessage.listeners.filter((listener) => listener.type === "keyup").length, 1);
  assert.equal(Boolean(sidebar.querySelector("#chat-media-chat-upload-area")), true);
});

test("paste prefers the first supported file without reading its private HTML source", async (t) => {
  const { sidebar } = installChatDom();
  t.after(clearChatDom);
  const read = t.mock.fn();
  globalThis.FileReader = class {
    addEventListener() {}
    readAsDataURL = read;
  };
  t.after(() => delete globalThis.FileReader);

  const first = new File(["first"], "first.png", { type: "image/png" });
  const second = new File(["second"], "second.jpg", { type: "image/jpeg" });
  const files = [new File(["notes"], "notes.txt"), first, second];
  const items = files.map((file) => ({ kind: "file", getAsFile: () => file }));
  const getData = t.mock.fn(() => '<img src="https://cdn.example/private.png">');

  await processDropAndPasteImages({ items, getData }, sidebar);
  await processDropAndPasteImages({ files, getData }, sidebar);
  assert.equal(getData.mock.callCount(), 0);
  assert.equal(read.mock.callCount(), 2);
  for (const call of read.mock.calls) assert.equal(call.arguments[0], first);
});

/**
 * Provide the DOM and upload API used by a drop containing only HTML.
 * @param {import("node:test").TestContext} t
 */
function installImageDrop(t) {
  const { sidebar } = installChatDom();
  initUploadArea(sidebar);
  globalThis.location = { origin: "https://foundry.example" };
  globalThis.DOMParser = class {
    parseFromString(html) {
      const images = Array.from(html.matchAll(/<img src="([^"]+)">/gu), ([, src]) => ({ src }));
      return {
        body: { querySelector: () => images[0] ?? null, textContent: html.replace(/<img src="[^"]+">/gu, "") },
        querySelectorAll: () => images,
      };
    }
  };
  globalThis.document.createElement = (tag) => {
    if (tag === "template") return { content: { firstElementChild: createElement("div") } };
    return createElement(tag);
  };
  const upload = t.mock.fn(async (_source, _folder, file) => ({ path: `uploads/${file.name}` }));
  globalThis.foundry = { applications: { apps: { FilePicker: { implementation: { upload } } } } };
  t.after(() => {
    removeAllFromQueue(sidebar);
    delete globalThis.foundry;
    delete globalThis.DOMParser;
    delete globalThis.location;
    clearChatDom();
  });

  const drop = async (...urls) => {
    removeAllFromQueue(sidebar);
    const getData = () => urls.map((url) => `<img src="${url}">`).join("");
    await processDropAndPasteImages({ items: [], getData }, sidebar);
    return getImageQueue().map((entry) => entry.imageSrc);
  };
  return { drop, upload };
}

test("an HTML drop uploads just the first image using the response type", async (t) => {
  const { drop, upload } = installImageDrop(t);
  const download = t.mock.method(globalThis, "fetch", async () => {
    return new Response("GIF89a", { headers: { "Content-Type": "image/gif; charset=binary" } });
  });
  const url = "https://foundry.example.cdn.example/signed?token=abc";
  const sources = await drop(url, "https://cdn.example/second.gif");
  assert.equal(download.mock.callCount(), 1);
  const [source, options] = download.mock.calls[0].arguments;
  assert.equal(source, url);
  assert.equal(options.credentials, "omit");
  assert.equal(upload.mock.callCount(), 1);
  const file = upload.mock.calls[0].arguments[2];
  assert.equal(file.type, "image/gif");
  assert.equal(await file.text(), "GIF89a");
  assert.match(file.name, /^[a-z0-9]+\.gif$/u);
  assert.deepEqual(sources, [`uploads/${file.name}`]);
});

test("unreadable images keep their links and local or restricted sources are never fetched", async (t) => {
  const { drop, upload } = installImageDrop(t);
  const download = t.mock.method(globalThis, "fetch", async () => {
    throw new TypeError("Blocked by CORS");
  });
  const url = "https://cdn.example/image.png";
  assert.deepEqual(await drop(url), [url]);
  download.mock.mockImplementation(async () => {
    return new Response("<html>", { headers: { "Content-Type": "text/html" } });
  });
  assert.deepEqual(await drop(url), [url]);
  // A source on this Foundry host is stored as a root-relative path so every client can resolve it.
  const local = "https://foundry.example/uploads/map.png";
  assert.deepEqual(await drop(local), ["/uploads/map.png"]);
  assert.deepEqual(await drop("https://static.wikia.example/map.png"), []);
  globalThis.game.permissions.FILES_UPLOAD = [];
  assert.deepEqual(await drop(url), [url]);
  assert.equal(download.mock.callCount(), 2);
  assert.equal(upload.mock.callCount(), 0);
});

test("a downloaded image over the upload limit is rejected without posting the original URL", async (t) => {
  const { drop, upload } = installImageDrop(t);
  globalThis.game.settings.get = (_namespace, key) => (key === "maxUploadSize" ? 1 : undefined);
  globalThis.game.i18n.format = (key) => key;
  const warn = t.mock.method(globalThis.ui.notifications, "warn");
  t.mock.method(console, "warn", () => {});
  t.mock.method(globalThis, "fetch", async () => {
    return new Response(new Uint8Array(1024 * 1024 + 1), { headers: { "Content-Type": "image/gif" } });
  });
  assert.deepEqual(await drop("https://cdn.example/large.gif"), []);
  assert.equal(warn.mock.calls[0].arguments[0], `${MODULE_ID}.uploadTooLarge`);
  assert.equal(upload.mock.callCount(), 0);
});
