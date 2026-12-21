// Marian (opus-mt-zh-en) tokenizer: whitespace-split + metaspace + unigram Viterbi, EOS appended. Vocab/scores from tokenizer.json.
export interface MarianTokenizer {
  encode(text: string): Int32Array;
  decode(ids: ArrayLike<number>): string;
}

export function createMarianTokenizer(vocabText: string, scores: Float32Array, eosId = 0, unkId = 1): MarianTokenizer {
  const pieces = vocabText.split("\n");
  const vocab = new Map<string, number>();
  for (let i = 0; i < pieces.length; i++) vocab.set(pieces[i], i);
  let minScore = Infinity; for (let i = 0; i < scores.length; i++) if (scores[i] < minScore) minScore = scores[i];
  const unkScore = minScore - 10;
  let maxPiece = 1; for (const p of pieces) { const n = Array.from(p).length; if (n > maxPiece) maxPiece = n; }
  if (maxPiece > 32) maxPiece = 32;

  function viterbi(cps: string[]): number[] {
    const n = cps.length; const NEG = -1e30;
    const best = new Float64Array(n + 1).fill(NEG);
    const prev = new Int32Array(n + 1).fill(-1);
    const tok = new Int32Array(n + 1).fill(-1);
    best[0] = 0;
    for (let i = 0; i < n; i++) {
      if (best[i] === NEG) continue;
      const lim = Math.min(n, i + maxPiece);
      for (let j = i + 1; j <= lim; j++) {
        const sub = j === i + 1 ? cps[i] : cps.slice(i, j).join("");
        const id = vocab.get(sub);
        if (id !== undefined) { const sc = best[i] + scores[id]; if (sc > best[j]) { best[j] = sc; prev[j] = i; tok[j] = id; } }
      }
      if (i + 1 <= n) { const sc = best[i] + unkScore; if (sc > best[i + 1]) { best[i + 1] = sc; prev[i + 1] = i; tok[i + 1] = unkId; } }
    }
    const out: number[] = []; let pos = n;
    while (pos > 0) { out.push(tok[pos]); pos = prev[pos]; if (pos < 0) break; }
    out.reverse(); return out;
  }

  return {
    encode(text: string): Int32Array {
      const words = String(text ?? "").trim().split(/\s+/).filter((w) => w.length > 0);
      const ids: number[] = [];
      for (const w of words) { const cps = Array.from("\u2581" + w); ids.push(...viterbi(cps)); }
      ids.push(eosId);
      return Int32Array.from(ids);
    },
    decode(ids: ArrayLike<number>): string {
      let s = "";
      for (let i = 0; i < ids.length; i++) { const p = pieces[ids[i]] ?? ""; if (ids[i] === eosId || ids[i] === 65000) continue; s += p; }
      return s.replace(/\u2581/g, " ").trim();
    },
  };
}
