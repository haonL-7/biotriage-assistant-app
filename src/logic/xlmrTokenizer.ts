// Minimal XLM-R SentencePiece-unigram tokenizer for multilingual-e5 query encoding.
// Vocab + scores are the compact assets generated from tokenizer.json (e5_vocab.txt / e5_scores.f32).
export interface XlmrTokenizer {
  encode(text: string, maxTokens?: number): Int32Array; // [bos, ...ids, eos]
}

export interface XlmrOptions { bos?: number; eos?: number; unk?: number }

export function createXlmrTokenizer(vocabText: string, scores: Float32Array, opts: XlmrOptions = {}): XlmrTokenizer {
  const pieces = vocabText.split("\n");
  const vocab = new Map<string, number>();
  for (let i = 0; i < pieces.length; i++) vocab.set(pieces[i], i);
  const BOS = opts.bos ?? 0, EOS = opts.eos ?? 2, UNK = opts.unk ?? 3;
  let minScore = Infinity; for (let i = 0; i < scores.length; i++) if (scores[i] < minScore) minScore = scores[i];
  const unkScore = minScore - 10;
  let maxPieceChars = 1; for (const p of pieces) { const n = Array.from(p).length; if (n > maxPieceChars) maxPieceChars = n; }
  if (maxPieceChars > 32) maxPieceChars = 32;

  function viterbi(cps: string[]): number[] {
    const n = cps.length; const NEG = -1e30;
    const best = new Float64Array(n + 1).fill(NEG);
    const prev = new Int32Array(n + 1).fill(-1);
    const tok = new Int32Array(n + 1).fill(-1);
    best[0] = 0;
    for (let i = 0; i < n; i++) {
      if (best[i] === NEG) continue;
      const lim = Math.min(n, i + maxPieceChars);
      for (let j = i + 1; j <= lim; j++) {
        const sub = j === i + 1 ? cps[i] : cps.slice(i, j).join("");
        const id = vocab.get(sub);
        if (id !== undefined) { const sc = best[i] + scores[id]; if (sc > best[j]) { best[j] = sc; prev[j] = i; tok[j] = id; } }
      }
      if (i + 1 <= n) { const sc = best[i] + unkScore; if (sc > best[i + 1]) { best[i + 1] = sc; prev[i + 1] = i; tok[i + 1] = UNK; } }
    }
    const out: number[] = []; let pos = n;
    while (pos > 0) { out.push(tok[pos]); pos = prev[pos]; if (pos < 0) break; }
    out.reverse(); return out;
  }

  return {
    encode(text: string, maxTokens = 512): Int32Array {
      let s = String(text ?? "").normalize("NFKC").replace(/\s+/g, " ").trim();
      s = "\u2581" + s.replace(/ /g, "\u2581");
      const ids = viterbi(Array.from(s));
      const keep = ids.slice(0, Math.max(0, maxTokens - 2));
      return Int32Array.from([BOS, ...keep, EOS]);
    },
  };
}

export function toInt64Tensor(ids: Int32Array): BigInt64Array {
  const out = new BigInt64Array(ids.length);
  for (let i = 0; i < ids.length; i++) out[i] = BigInt(ids[i]);
  return out;
}
