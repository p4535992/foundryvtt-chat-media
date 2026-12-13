import { MODULE_ID, translationKey } from "./constants.js";

/** Restore the registered defaults for this module's visible preferences. */
async function resetModuleSettings() {
  if (!game.user.isGM) return;
  let changed = false;
  let reload = false;
  let worldReload = false;
  for (const setting of game.settings.settings.values()) {
    if (setting.namespace !== MODULE_ID || !setting.config) continue;
    let value = typeof setting.default === "function" ? setting.default() : setting.default;
    if (value === undefined) {
      const field = "field" in setting ? setting.field : setting.type;
      if (
        field &&
        typeof field === "object" &&
        "getInitialValue" in field &&
        typeof field.getInitialValue === "function"
      ) {
        value = field.getInitialValue();
      }
    }
    if (value === undefined || foundry.utils.equals(game.settings.get(MODULE_ID, setting.key), value)) continue;

    await game.settings.set(MODULE_ID, setting.key, foundry.utils.deepClone(value));
    changed = true;
    if (setting.requiresReload) {
      reload = true;
      if (setting.scope === "world") worldReload = true;
    }
  }
  if (!changed) return;
  await game.settings.sheet.render({ force: false });
  if (reload) await foundry.applications.settings.SettingsConfig.reloadConfirm({ world: worldReload });
}

/** Register a native settings menu with a confirmation dialog. */
export function registerResetMenu() {
  const title = translationKey("Settings.Reset.Label");
  game.settings.registerMenu(MODULE_ID, "resetDefaults", {
    name: translationKey("Settings.Reset.Name"),
    label: title,
    hint: "",
    icon: "fa-solid fa-arrow-rotate-left",
    restricted: true,
    type: class ResetSettingsDialog extends foundry.applications.api.DialogV2 {
      constructor() {
        super({
          window: { title },
          content: game.i18n.localize(translationKey("Settings.Reset.Prompt")),
          modal: true,
          buttons: [
            { action: "cancel", label: translationKey("Settings.Reset.Cancel"), default: true },
            { action: "reset", label: translationKey("Settings.Reset.Confirm"), callback: resetModuleSettings },
          ],
        });
      }
    },
  });
}
