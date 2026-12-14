/**
 * Exercise the chat media initialization guards with a minimal jQuery stand-in.
 * @module
 */

import assert from "node:assert/strict";
import test from "node:test";
import { initChatSidebar } from "../src/scripts/chat-media/components/chat-sidebar.js";
import { initUploadArea } from "../src/scripts/chat-media/components/upload-area.js";
import { initializeChatMediaUi } from "../src/scripts/chat-media/ui.js";
import { MODULE_ID } from "../src/scripts/constants.js";

/**
 * Build a jQuery-like collection that records the calls made through it.
 * @param {object[]} [elements]
 * @param {{label: string, method: string}[]} [calls]
 * @param {string} [label]
 * @returns {any}
 */
function fakeCollection(elements = [], calls = [], label = "collection") {
  const collection = [...elements];
  const record =
    (method) =>
    (...args) => {
      calls.push({ args, label, method });
      return collection;
    };
  collection.before = record("before");
  collection.after = record("after");
  collection.append = record("append");
  collection.on = record("on");
  collection.trigger = record("trigger");
  collection.addClass = record("addClass");
  collection.removeClass = record("removeClass");
  collection.remove = record("remove");
  collection.removeAttr = record("removeAttr");
  collection.focus = record("focus");
  collection.animate = record("animate");
  collection.find = () => fakeCollection();
  collection.each = () => collection;
  collection.attr = () => undefined;
  collection.height = () => 0;
  return collection;
}

/**
 * Install a fake sidebar, document, jQuery, Hooks, and Foundry globals.
 * @returns {{calls: {label: string, method: string}[], hooks: string[], registry: Map<string, any>}}
 */
function installChatDom() {
  const calls = [];
  const hooks = [];
  const registry = new Map();
  const textArea = { addEventListener: () => {} };
  const sidebarElement = {
    closest: () => sidebarElement,
    querySelector: (selector) => (selector === "#chat-message" ? textArea : null),
  };
  const sidebar = fakeCollection([sidebarElement], calls, "sidebar");
  sidebar.find = (selector) => registry.get(selector) ?? fakeCollection([], calls, selector);
  registry.set("#chat-message", fakeCollection([textArea], calls, "#chat-message"));
  registry.set("#roll-privacy", fakeCollection([{}], calls, "#roll-privacy"));
  registry.set("#chat-media-chat-upload-area", fakeCollection([], calls, "#chat-media-chat-upload-area"));

  globalThis.document = { querySelector: (selector) => (selector === "#chat-message" ? sidebarElement : null) };
  globalThis.$ = (value) => {
    if (value === sidebarElement) return sidebar;
    if (typeof value !== "string") return fakeCollection([value], calls, "node");
    const element = { addEventListener: () => {} };
    if (value.includes('id="chat-media-chat-upload-area"')) {
      registry.set("#chat-media-chat-upload-area", fakeCollection([element], calls, "#chat-media-chat-upload-area"));
    }
    return fakeCollection([element], calls, "created");
  };
  globalThis.Hooks = { on: (name) => hooks.push(name) };
  globalThis.game = {
    user: { isGM: true, role: 1, viewedScene: "scene-1" },
    i18n: { localize: (key) => key },
    permissions: { FILES_UPLOAD: [1, 2] },
    settings: { get: (namespace, key) => (namespace === MODULE_ID && key === "uploadButton" ? true : undefined) },
  };
  globalThis.ui = { notifications: { warn: () => {} } };
  return { calls, hooks, registry };
}

/** Remove the globals installed for a test. */
function clearChatDom() {
  delete globalThis.document;
  delete globalThis.$;
  delete globalThis.Hooks;
  delete globalThis.game;
  delete globalThis.ui;
}

test("the message hook is registered once even when the sidebar helper runs again", (t) => {
  const { hooks } = installChatDom();
  t.after(clearChatDom);
  const textArea = { addEventListener: () => {} };
  const sidebar = fakeCollection([{ querySelector: () => textArea }]);

  initChatSidebar(sidebar);
  initChatSidebar(sidebar);

  assert.equal(hooks.filter((name) => name === "preCreateChatMessage").length, 1);
});

test("the upload area is inserted once even when the sidebar is prepared again", (t) => {
  const { calls, registry } = installChatDom();
  t.after(clearChatDom);
  const sidebar = fakeCollection([{}], calls, "sidebar");
  sidebar.find = (selector) => registry.get(selector) ?? fakeCollection([], calls, selector);

  initUploadArea(sidebar);
  initUploadArea(sidebar);

  assert.equal(calls.filter((call) => call.method === "before").length, 1);
  assert.equal(registry.get("#chat-media-chat-upload-area")[0] !== undefined, true);
});

test("the chat controls initialize once per client", (t) => {
  const { calls } = installChatDom();
  t.after(clearChatDom);

  initializeChatMediaUi();
  const callsAfterFirstRender = calls.length;
  initializeChatMediaUi();

  assert.equal(calls.length, callsAfterFirstRender);
  assert.equal(calls.filter((call) => call.method === "before").length, 1);
  assert.equal(calls.filter((call) => call.label === "#roll-privacy" && call.method === "append").length, 2);
  assert.equal(calls.filter((call) => call.method === "on").length >= 2, true);
});
