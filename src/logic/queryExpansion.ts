// App-side supplement to the vendored Chinese→English lexicon (src/core/lexicon.ts is verbatim from core/src).
// Only used when a corpus search returns nothing: adds English terms for common phrasings the core lexicon misses
// (e.g. 蛋白质结构 — the core has 蛋白结构 only, so 「蛋白质结构预测的最新进展」 used to return zero hits).
const EXTRA_TERMS: Record<string, string[]> = {
  "蛋白质结构预测": ["protein structure prediction", "protein structure", "structure prediction", "fold"],
  "蛋白质结构": ["protein structure", "fold"],
  "结构预测": ["structure prediction", "protein structure"],
  "蛋白质": ["protein"],
  "冷冻电镜": ["cryo-em", "cryo-electron microscopy"],
  "耐药": ["resistance", "drug resistance"],
  "靶点": ["target"],
  "测序": ["sequencing"],
  "诊断": ["diagnosis"],
  "标志物": ["biomarker"],
  "免疫治疗": ["immunotherapy"],
  "微生物组": ["microbiome"],
  "转录组": ["transcriptome"],
  "调控": ["regulation"],
  "变异": ["variant"],
  "表达": ["expression"],
  "疾病": ["disease"],
  "治疗": ["treatment", "therapy"],
};

export function expandQueryForCorpus(query: string): string {
  const q = String(query ?? "");
  if (!q) return q;
  const extra: string[] = [];
  for (const [cn, ens] of Object.entries(EXTRA_TERMS)) if (q.includes(cn)) extra.push(...ens);
  if (extra.length === 0) return q;
  return q + " " + Array.from(new Set(extra)).join(" ");
}
