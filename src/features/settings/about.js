/* Settings › About */
import { extend } from "../registry.js";
import { icon } from "../../icons.js";

extend("settings.section", { id: "about", order: 90,
  render: () => `<div class="card"><h2>${icon("info")}About</h2><p class="note">BrewLog · Your brews and personal settings live in your own storage (the config/ folder), never in the app. Salt ion math is exact; pH prediction is an estimate — measure and log it.</p></div>` });
