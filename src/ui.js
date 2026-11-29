import { PREVIEW } from "./env.js";
import { $, esc } from "./util.js";

/* fields: [{ id, label, value }] shows labelled boxes and returns { id: text } (null when cancelled) */
export function ask(msg, { input = false, ok = "OK", cancel = "Cancel", value = "", text = null, fields = null } = {}) {
  return new Promise(res => {
    const d = document.createElement("div"); d.className = "modal";
    d.innerHTML = `<div class="box"><p>${esc(msg)}</p>${input ? `<input id="askv" value="${esc(value)}">` : ""}${fields ? fields.map(f => `<label class="askl">${esc(f.label)}<input data-askf="${esc(f.id)}" value="${esc(f.value ?? "")}" placeholder="${esc(f.ph || "")}"></label>`).join("") : ""}${text != null ? `<textarea id="askt" rows="12" readonly>${esc(text)}</textarea>` : ""}
      <div class="btns" style="justify-content:flex-end;margin-top:12px">${cancel ? `<button class="btn" data-a="0">${esc(cancel)}</button>` : ""}<button class="btn pri" data-a="1">${esc(ok)}</button></div></div>`;
    document.body.appendChild(d); const iv = d.querySelector("#askv"), fv = [...d.querySelectorAll("[data-askf]")]; (iv || fv[0])?.focus();
    const close = v => { d.remove(); res(v); };
    d.querySelector('[data-a="1"]').onclick = async () => {
      if (text != null) { try { await navigator.clipboard.writeText(text); toast("Copied"); } catch { d.querySelector("#askt").select(); toast("Select all and copy"); return; } }
      close(input ? iv.value.trim() : fields ? Object.fromEntries(fv.map(x => [x.dataset.askf, x.value.trim()])) : true); };
    d.querySelector('[data-a="0"]')?.addEventListener("click", () => close(input || fields ? null : false));
    [iv, ...fv].forEach(x => x?.addEventListener("keydown", e => { if (e.key === "Enter") d.querySelector('[data-a="1"]').click(); }));
  });
}
export function toast(m, ms = 2200, action = null) {
  const t = $("#toast"); t.textContent = m; t.classList.toggle("act", !!action);
  if (action) { const b = document.createElement("button"); b.textContent = action.label; b.onclick = () => { t.classList.remove("on"); action.fn(); }; t.append(" ", b); }
  t.classList.add("on"); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove("on"), ms);
}
/* Save a file. The preview can't download, so it shows the text with a Copy button instead. */
export function download(name, text, type) {
  if (PREVIEW) return ask(`Downloads are blocked in the preview. Here is ${name}:`, { text, ok: "Copy", cancel: "Close" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
