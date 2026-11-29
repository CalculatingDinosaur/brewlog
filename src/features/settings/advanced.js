/* Settings › Advanced: tools for people who want to see and fix the raw data */
import { Config } from "../../data/config.js";
import { toast } from "../../ui.js";
import { extend } from "../registry.js";
import { icon } from "../../icons.js";

extend("settings.section", { id: "advanced", order: 85,
  render() {
    const on = !!Config.get("brewday").advanced?.json_editor;
    return `<details class="card" data-test="advanced-settings"><summary>${icon("gear")}Advanced</summary>
      <label class="chk"><input type="checkbox" id="advjson" ${on ? "checked" : ""}> Show "Edit JSON" on brews</label>
      <p class="note">Adds an Edit JSON button to each brew, for viewing and fixing its whole record. Edits are checked before they're saved, and Undo takes them back.</p>
    </details>`;
  },
  bind(m) {
    const el = m.querySelector("#advjson"); if (!el) return;
    el.onchange = () => { const bd = Config.get("brewday"); bd.advanced = { ...(bd.advanced || {}), json_editor: el.checked }; Config.save("brewday"); toast(el.checked ? "Edit JSON is on" : "Edit JSON is off"); };
  } });
