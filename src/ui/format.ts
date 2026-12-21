// Pure display helpers (no React Native imports) — tested under node --test.
import type { LocalCitation, QAScope } from "../logic/qa.ts";
import { getLang } from "./lang.ts";

export const DOMAIN_LABELS: Record<string, string> = {
  "ai-drug-discovery": "AI 药物发现",
  "computational-genomics": "计算基因组学",
  "databases-knowledge-graphs": "数据库与知识图谱",
  evidence: "循证证据",
  "gut-legacy": "肠道菌群",
  "metagenomics-informatics": "宏基因组信息学",
  "ml-biology": "机器学习 × 生物",
  "single-cell-omics": "单细胞组学",
  "structural-bioinformatics": "结构生物信息学",
  "systems-biology": "系统生物学",
  medicine: "医学",
  "public-health": "公共卫生",
  biology: "生物学",
  microbiology: "微生物与免疫",
  neuroscience: "神经科学",
  oncology: "肿瘤学",
  pharmacology: "药理与生物技术",
  nutrition: "营养学",
  other: "其他",
};


const DOMAIN_LABELS_EN: Record<string, string> = {
  "ai-drug-discovery": "AI Drug Discovery",
  "computational-genomics": "Computational Genomics",
  "databases-knowledge-graphs": "Databases & Knowledge Graphs",
  evidence: "Evidence",
  "gut-legacy": "Gut Microbiome",
  "metagenomics-informatics": "Metagenomics Informatics",
  "ml-biology": "ML × Biology",
  "single-cell-omics": "Single-Cell Omics",
  "structural-bioinformatics": "Structural Bioinformatics",
  "systems-biology": "Systems Biology",
  medicine: "Medicine",
  "public-health": "Public Health",
  biology: "Biology",
  microbiology: "Microbiology & Immunology",
  neuroscience: "Neuroscience",
  oncology: "Oncology",
  pharmacology: "Pharmacology & Biotech",
  nutrition: "Nutrition",
  other: "Other",
};

export function domainLabel(domain: string | undefined): string {
  if (!domain) return "";
  if (getLang() === "en") return DOMAIN_LABELS_EN[domain] ?? domain;
  return DOMAIN_LABELS[domain] ?? domain;
}

/** One-line provenance for a citation: domain · journal (year) · source file. */
export function citationMeta(c: LocalCitation): string {
  const bits: string[] = [];
  if (c.origin === "corpus" && c.domain) bits.push(domainLabel(c.domain));
  if (c.journal) bits.push(c.journal + (c.year ? " (" + c.year + ")" : ""));
  else if (c.year) bits.push(String(c.year));
  if (c.origin === "memory" && c.source && c.source !== c.title) bits.push(c.source);
  return bits.join(" · ");
}

export const SCOPE_LABELS: Record<QAScope, string> = { all: "全部", memory: "用户记忆", corpus: "站点语料" };

/** Short "what will be searched" line under the composer. */
export function scopeSummary(scope: QAScope, memoryCount: number, corpusCount: number): string {
  if (scope === "memory") return "检索 " + memoryCount + " 条用户记忆";
  if (scope === "corpus") return "检索 " + corpusCount + " 篇站点论文";
  return memoryCount + " 条记忆 + " + corpusCount + " 篇论文";
}
