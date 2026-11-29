import { DBX_APP_KEY, PREVIEW, REDIRECT_URI } from "../env.js";
import { lsGet, lsSet } from "../util.js";

/* ============================================================ Dropbox (PKCE, app folder) */
export const MAX_FILE_BYTES = 5 * 1024 * 1024;   // a brew file is a few KB; anything this big isn't ours
export const Dbx = {
  get tok() { return lsGet("dbx", null); },
  set tok(v) { lsSet("dbx", v); },
  connected() { return !PREVIEW && !!this.tok?.refresh_token; },
  async login() {
    const ver = b64url(crypto.getRandomValues(new Uint8Array(48)));
    const chal = b64url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(ver))));
    const state = b64url(crypto.getRandomValues(new Uint8Array(16)));
    sessionStorage.setItem("pkce", ver); sessionStorage.setItem("oauth_state", state);
    const u = new URL("https://www.dropbox.com/oauth2/authorize");
    Object.entries({ client_id: DBX_APP_KEY, response_type: "code", code_challenge: chal, code_challenge_method: "S256",
      redirect_uri: REDIRECT_URI, token_access_type: "offline", state }).forEach(([k, v]) => u.searchParams.set(k, v));
    location.href = u.toString();
  },
  /* state must match the one this browser sent, so a sign-in link from someone else can't connect their account here */
  async finishLogin(code, state) {
    const ver = sessionStorage.getItem("pkce"), want = sessionStorage.getItem("oauth_state");
    sessionStorage.removeItem("pkce"); sessionStorage.removeItem("oauth_state");
    if (!ver || !want || state !== want) { history.replaceState(null, "", REDIRECT_URI); throw new Error("Sign-in didn't start on this device, so it was ignored. Try again from Settings."); }
    const res = await fetch("https://api.dropboxapi.com/oauth2/token", { method: "POST",
      body: new URLSearchParams({ code, grant_type: "authorization_code", code_verifier: ver, client_id: DBX_APP_KEY, redirect_uri: REDIRECT_URI }) });
    if (!res.ok) throw new Error("Dropbox sign-in failed: " + await res.text());
    const j = await res.json();
    this.tok = { access_token: j.access_token, refresh_token: j.refresh_token, exp: Date.now() + (j.expires_in - 60) * 1000, account: j.account_id };
    history.replaceState(null, "", REDIRECT_URI);
  },
  logout() { lsSet("dbx", null); },
  async access() {
    const t = this.tok; if (!t) throw new Error("not connected");
    if (Date.now() < t.exp) return t.access_token;
    const res = await fetch("https://api.dropboxapi.com/oauth2/token", { method: "POST",
      body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: t.refresh_token, client_id: DBX_APP_KEY }) });
    if (!res.ok) throw new Error("token refresh failed");
    const j = await res.json(); t.access_token = j.access_token; t.exp = Date.now() + (j.expires_in - 60) * 1000; this.tok = t;
    return t.access_token;
  },
  async rpc(ep, body) {
    const res = await fetch("https://api.dropboxapi.com/2/" + ep, { method: "POST",
      headers: { Authorization: "Bearer " + await this.access(), "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (!res.ok) { const e = new Error(await res.text()); e.status = res.status; throw e; }
    return res.json();
  },
  async download(path) {
    const res = await fetch("https://content.dropboxapi.com/2/files/download", { method: "POST",
      headers: { Authorization: "Bearer " + await this.access(), "Dropbox-API-Arg": headerJson({ path }) } });
    if (res.status === 409) return null;
    if (!res.ok) throw new Error(await res.text());
    const meta = JSON.parse(res.headers.get("Dropbox-API-Result") || "{}");
    if (meta.size > MAX_FILE_BYTES) throw new Error(`${path} is too large to be a BrewLog file`);
    return { data: JSON.parse(await res.text()), rev: meta.rev };
  },
  async upload(path, obj, rev) {
    const mode = rev ? { ".tag": "update", update: rev } : { ".tag": "overwrite" };
    const res = await fetch("https://content.dropboxapi.com/2/files/upload", { method: "POST",
      headers: { Authorization: "Bearer " + await this.access(), "Content-Type": "application/octet-stream",
        "Dropbox-API-Arg": headerJson({ path, mode, mute: true, autorename: false }) },
      body: JSON.stringify(obj, null, 2) });
    if (res.status === 409) { const e = new Error("conflict"); e.conflict = true; throw e; }
    if (!res.ok) throw new Error(await res.text());
    return (await res.json()).rev;
  },
};
export function b64url(bytes) { return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
export function headerJson(o) { return JSON.stringify(o).replace(/[\u007f-￿]/g, c => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0")); }
