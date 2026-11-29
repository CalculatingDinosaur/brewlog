/* Line icons drawn for BrewLog: 24×24, stroked in the text colour, so they match the theme and look the same on every device.
   Always shown next to a word, never instead of one (they're hidden from screen readers). */
const P = {
  trash:   '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/><path d="M10 11v6M14 11v6"/>',
  plus:    '<path d="M12 5v14M5 12h14"/>',
  import:  '<path d="M14 3H5v18h14V8z"/><path d="M14 3v5h5"/><path d="M12 11v6M9 14l3 3 3-3"/>',
  pencil:  '<path d="M4 20l1.2-4.8L15.5 4.9l3.6 3.6L8.8 18.8z"/><path d="M13.4 7l3.6 3.6"/>',
  grain:   '<path d="M12 21V8"/><path d="M12 8c-2-1-3-3-3-5 2 0 3 1.5 3 3.5 0-2 1-3.5 3-3.5 0 2-1 4-3 5z"/><path d="M12 13c-2.2-.6-3.6-2.2-3.8-4.4 2.2.2 3.6 1.8 3.8 4.4zm0 0c2.2-.6 3.6-2.2 3.8-4.4-2.2.2-3.6 1.8-3.8 4.4z"/><path d="M12 18c-2.2-.6-3.6-2.2-3.8-4.4 2.2.2 3.6 1.8 3.8 4.4zm0 0c2.2-.6 3.6-2.2 3.8-4.4-2.2.2-3.6 1.8-3.8 4.4z"/>',
  drop:    '<path d="M12 3c3.5 4.2 6 7.4 6 10.5a6 6 0 0 1-12 0C6 10.4 8.5 7.2 12 3z"/>',
  flame:   '<path d="M12 21a6 6 0 0 0 6-6c0-3.5-2.5-5.5-3.5-9-1.5 2-2 3.5-2 5-1-1-1.5-2.5-1.5-4C8 9 6 11.5 6 15a6 6 0 0 0 6 6z"/><path d="M12 21a2.5 2.5 0 0 0 2.5-2.5c0-1.5-1-2.3-2.5-4-1.5 1.7-2.5 2.5-2.5 4A2.5 2.5 0 0 0 12 21z"/>',
  vessel:  '<path d="M4 7h16l-1.5 13h-13z"/><path d="M4 7c0-2 3.6-3 8-3s8 1 8 3"/><path d="M8 12h8"/>',
  boil:    '<path d="M4 10h16v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><path d="M2 10h20"/><path d="M9 3c-1 1 1 2 0 3.5M13 3c-1 1 1 2 0 3.5M17 3c-1 1 1 2 0 3.5"/>',
  chill:   '<path d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7"/><path d="M9.5 3.5L12 6l2.5-2.5M9.5 20.5L12 18l2.5 2.5"/>',
  yeast:   '<circle cx="9" cy="10" r="4.5"/><circle cx="16.5" cy="15.5" r="3.5"/><circle cx="8" cy="18.5" r="1.8"/>',
  bubbles: '<circle cx="8" cy="15" r="4"/><circle cx="16" cy="8" r="3"/><circle cx="17" cy="17" r="2"/><circle cx="9" cy="5" r="1.5"/>',
  glass:   '<path d="M6 3h12l-1.5 17.5a1 1 0 0 1-1 .5h-7a1 1 0 0 1-1-.5z"/><path d="M6.5 8h11"/>',
  note:    '<path d="M5 3h10l4 4v14H5z"/><path d="M15 3v4h4M8 12h8M8 16h8"/>',
  scale:   '<path d="M12 4v16M7 20h10M4 7h16"/><path d="M6 7l-3 7a3 3 0 0 0 6 0zM18 7l-3 7a3 3 0 0 0 6 0z"/>',
  steps:   '<path d="M4 6h3M4 12h3M4 18h3M10 6h10M10 12h10M10 18h10"/>',
  gear:    '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
  tools:   '<path d="M3 9h18v10H3z"/><path d="M8 9V6h8v3M3 13h18"/>',
  flask:   '<path d="M9 3h6M10 3v6l-5.5 9.5A1.7 1.7 0 0 0 6 21h12a1.7 1.7 0 0 0 1.5-2.5L14 9V3"/><path d="M7 15h10"/>',
  gauge:   '<path d="M10 2h4v14a2 2 0 0 1-4 0z"/><path d="M10 6h2M10 9h2M10 12h2"/><path d="M12 18v4"/>',
  sun:     '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  storage: '<path d="M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3z"/><path d="M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
  info:    '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
  clock:   '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
};
export const ICON_NAMES = Object.keys(P);
export function icon(name) {
  const p = P[name]; if (!p) return "";
  return `<svg class="ic" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true" focusable="false">${p}</svg>`;
}
