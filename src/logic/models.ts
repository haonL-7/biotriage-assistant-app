// In-app model catalogue + pure helpers (no RN imports).

export interface ModelPreset {
  id: string;
  name: string;
  quant: string;
  sizeMB: number;
  url: string;
  note: string;
}

export const MODEL_PRESETS: ModelPreset[] = [
  {
    id: "qwen3-0.6b-q4km",
    name: "Qwen3-0.6B",
    quant: "Q4_K_M",
    sizeMB: 378,
    url: "https://huggingface.co/unsloth/Qwen3-0.6B-GGUF/resolve/main/Qwen3-0.6B-Q4_K_M.gguf",
    note: "推荐 · 体积小，中端手机也能跑",
  },
  {
    id: "qwen3-1.7b-q4km",
    name: "Qwen3-1.7B",
    quant: "Q4_K_M",
    sizeMB: 1056,
    url: "https://huggingface.co/unsloth/Qwen3-1.7B-GGUF/resolve/main/Qwen3-1.7B-Q4_K_M.gguf",
    note: "更聪明 · 需要 8GB+ 内存的手机",
  },
];

export function fileNameForPreset(p: ModelPreset): string {
  return p.name + "-" + p.quant + ".gguf";
}

export function formatBytes(bytes: number): string {
  const b = Math.max(0, Number(bytes) || 0);
  if (b >= 1024 * 1024 * 1024) return (b / (1024 * 1024 * 1024)).toFixed(2) + " GB";
  if (b >= 1024 * 1024) return Math.round(b / (1024 * 1024)) + " MB";
  if (b >= 1024) return Math.round(b / 1024) + " KB";
  return Math.round(b) + " B";
}

export function isHttpUrl(url: string): boolean {
  return /^https?:\/\//i.test(String(url ?? "").trim());
}

export interface InstalledModel { name: string; path: string; sizeBytes: number; }
