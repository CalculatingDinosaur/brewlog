/* Settings › Advanced: tools for people who want to see and fix the raw data */
import { Config } from "../../data/config.js";
import { toast } from "../../ui.js";
import { extend } from "../registry.js";
import { icon } from "../../icons.js";

extend("settings.section", { id: "advanced", order: 85,
  render() {
    const on = !!Config.get("brewday").advanced?.json_editor, aliasesOn = !!Config.get("brewday").advanced?.aliases;
    return `<details class="card" data-test="advanced-settings"><summary>${icon("gear")}Advanced</summary>
      <label class="chk"><input type="checkbox" id="advjson" ${on ? "checked" : ""}> Show "Edit JSON" on brews</label>
      <p class="note">Adds an Edit JSON button to each brew, for viewing and fixing its whole record. Edits are checked before they're saved, and Undo takes them back.</p>
      <label class="chk"><input type="checkbox" id="advaliases" ${aliasesOn ? "checked" : ""}> Show "Name aliases" in Settings</label>
      <p class="note">For linking brew names that are the same recipe (House Pale / Pale Ale (House), Stout / Dry Stout).</p>
    </details>`;
  },
  bind(m, redraw) {
    const al = m.querySelector("#advaliases");
    if (al) al.onchange = () => { const bd = Config.get("brewday"); bd.advanced = { ...(bd.advanced || {}), aliases: al.checked }; Config.save("brewday"); redraw(al.checked ? "Name aliases" : "Advanced"); };
    const el = m.querySelector("#advjson"); if (!el) return;
    el.onchange = () => { const bd = Config.get("brewday"); bd.advanced = { ...(bd.advanced || {}), json_editor: el.checked }; Config.save("brewday"); toast(el.checked ? "Edit JSON is on" : "Edit JSON is off"); };
  } });
