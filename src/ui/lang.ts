// Pure language state (no React Native imports) — shared by i18n.tsx, format.ts and galaxyHtml.ts.
export type Lang = "zh" | "en";

const STORAGE_KEY = "biotriage.lang";
let lang: Lang = "zh";
const subs = new Set<() => void>();

export function getLang(): Lang { return lang; }

export function setLang(l: Lang): void {
  if (l === lang) return;
  lang = l;
  try { if (typeof localStorage !== "undefined") localStorage.setItem(STORAGE_KEY, l); } catch {}
  subs.forEach(function (fn) { try { fn(); } catch {} });
}

export function subscribeLang(fn: () => void): () => void {
  subs.add(fn);
  return function () { subs.delete(fn); };
}

export function initLang(): void {
  try {
    if (typeof localStorage !== "undefined") {
      const v = localStorage.getItem(STORAGE_KEY);
      if (v === "en" || v === "zh") lang = v;
    }
  } catch {}
}

initLang();
