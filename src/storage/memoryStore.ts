// Persistence for imported memory docs: one JSON file under Paths.document (web: localStorage).
import { File, Paths } from "expo-file-system";
import { Platform } from "react-native";
import type { MemoryDoc } from "../core/memory.ts";

const FILE_NAME = "biotriage-memory-docs.json";
const WEB_KEY = "biotriage.local.memoryDocs.v1";

function normalize(data: unknown): MemoryDoc[] {
  if (!Array.isArray(data)) return [];
  const out: MemoryDoc[] = [];
  for (const item of data) {
    if (!item || typeof item !== "object") continue;
    const m = item as Record<string, unknown>;
    if (typeof m.id !== "string" || typeof m.title !== "string" || typeof m.content !== "string") continue;
    out.push({
      id: m.id,
      title: m.title,
      content: m.content,
      source: typeof m.source === "string" ? m.source : undefined,
      tags: Array.isArray(m.tags) ? m.tags.filter((t): t is string => typeof t === "string") : undefined,
      importedAt: typeof m.importedAt === "number" ? m.importedAt : undefined,
    });
  }
  return out;
}

export async function loadMemoryDocs(): Promise<MemoryDoc[]> {
  try {
    if (Platform.OS === "web") {
      const raw = typeof localStorage !== "undefined" ? localStorage.getItem(WEB_KEY) : null;
      return raw ? normalize(JSON.parse(raw)) : [];
    }
    const file = new File(Paths.document, FILE_NAME);
    if (!file.exists) return [];
    return normalize(JSON.parse(await file.text()));
  } catch {
    return [];
  }
}

export async function saveMemoryDocs(docs: MemoryDoc[]): Promise<void> {
  const json = JSON.stringify(docs);
  if (Platform.OS === "web") {
    if (typeof localStorage !== "undefined") localStorage.setItem(WEB_KEY, json);
    return;
  }
  const file = new File(Paths.document, FILE_NAME);
  if (!file.exists) file.create({ intermediates: true, overwrite: true });
  await file.write(json);
}
