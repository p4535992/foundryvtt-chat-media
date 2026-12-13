import assert from "node:assert/strict";
import { isDeepStrictEqual } from "node:util";
import test from "node:test";
import { MODULE_ID } from "../src/scripts/constants.js";
import { registerResetMenu } from "../src/scripts/settings-reset.js";

test("the reset menu restores only this module's visible preferences after confirmation", async (t) => {
  const settings = new Map();
  const values = new Map();
  const writes = [];
  const reloads = [];
  let renders = 0;
  let menu;
  const add = (namespace, key, initial, current, extra = {}) => {
    settings.set(`${namespace}.${key}`, { namespace, key, config: true, scope: "client", default: initial, ...extra });
    values.set(`${namespace}.${key}`, current);
  };
  globalThis.game = {
    user: { isGM: true },
    i18n: { localize: (key) => key },
    settings: {
      settings,
      registerMenu(namespace, key, options) {
        assert.equal(namespace, MODULE_ID);
        assert.equal(key, "resetDefaults");
        menu = options;
      },
      get: (namespace, key) => values.get(`${namespace}.${key}`),
      async set(namespace, key, value) {
        assert.equal(namespace, MODULE_ID);
        writes.push([key, value]);
        values.set(`${namespace}.${key}`, value);
      },
      sheet: {
        render: () => {
          renders++;
        },
      },
    },
  };
  globalThis.foundry = {
    applications: {
      api: {
        DialogV2: class {
          constructor(options) {
            this.options = options;
          }
        },
      },
      settings: { SettingsConfig: { reloadConfirm: (options) => reloads.push(options) } },
    },
    utils: { deepClone: structuredClone, equals: isDeepStrictEqual },
  };
  t.after(() => {
    delete globalThis.game;
    delete globalThis.foundry;
  });
  add(MODULE_ID, "private", false, true, { config: false });
  add(MODULE_ID + "-other", "world", 0, 9);

  add(MODULE_ID, "debug", false, true);
  add(MODULE_ID, "world", 0, 42, { scope: "world", requiresReload: true });
  add(MODULE_ID, "user", () => "", "old", { scope: "user" });
  add(MODULE_ID, "field", undefined, "old", { type: { getInitialValue: () => "initial" } });
  add(MODULE_ID, "same", { enabled: false }, { enabled: false });
  registerResetMenu();
  assert.equal(menu.restricted, true);
  const dialog = new menu.type();
  assert.equal(dialog.options.modal, true);
  const [cancel, reset] = dialog.options.buttons;
  assert.equal(cancel.default, true);
  assert.equal(cancel.action, "cancel");
  assert.equal(cancel.callback, undefined);
  assert.deepEqual(writes, []);
  globalThis.game.user.isGM = false;
  await reset.callback();
  assert.deepEqual(writes, []);
  globalThis.game.user.isGM = true;
  await reset.callback();
  assert.deepEqual(writes, [
    ["debug", false],
    ["world", 0],
    ["user", ""],
    ["field", "initial"],
  ]);
  assert.equal(values.get(`${MODULE_ID}.private`), true);
  assert.equal(values.get(`${MODULE_ID}-other.world`), 9);
  assert.equal(renders, 1);
  assert.deepEqual(reloads, [{ world: true }]);
  await reset.callback();
  assert.equal(writes.length, 4);
  assert.equal(reloads.length, 1);
});
