// Pure helpers for citation links (no RN imports) — only http(s) URLs are offered as "open in browser".

/** Returns a trimmed http(s) URL, or null when the value should not be opened. */
export function openableUrl(raw: unknown): string | null {
  const s = String(raw ?? "").trim();
  if (!/^https?:\/\/[^\s/]+\.[^\s]+$/i.test(s)) return null;
  return s;
}

/** Short host label for a link button, e.g. "pubmed.ncbi.nlm.nih.gov". */
export function urlHost(url: string): string {
  const m = /^https?:\/\/([^/?#\s]+)/i.exec(url);
  return m ? m[1].replace(/^www\./i, "") : url;
}
