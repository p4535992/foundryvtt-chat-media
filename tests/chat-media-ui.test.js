/**
 * Exercise the chat media initialization guards with a minimal DOM stand-in.
 * @module
 */

import assert from "node:assert/strict";
import test from "node:test";
import { initChatSidebar } from "../src/scripts/chat-media/components/chat-sidebar.js";
import { initUploadArea } from "../src/scripts/chat-media/components/upload-area.js";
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
