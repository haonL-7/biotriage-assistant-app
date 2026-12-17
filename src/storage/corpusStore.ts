// Persistent corpus snapshot (after an in-app update): one JSON file under Paths.document (web: localStorage).
import { File, Paths } from "expo-file-system";
import { Platform } from "react-native";
import { sanitizeCorpusUpdate, type CorpusUpdateRecord } from "../logic/corpusUpdate.ts";

const FILE_NAME = "biotriage-corpus-update.json";
const WEB_KEY = "biotriage.local.corpusUpdate.v1";

export async function loadCorpusUpdate(): Promise<CorpusUpdateRecord | null> {
  try {
    if (Platform.OS === "web") {
      const raw = typeof localStorage !== "undefined" ? localStorage.getItem(WEB_KEY) : null;
      return raw ? sanitizeCorpusUpdate(JSON.parse(raw)) : null;
    }
    const file = new File(Paths.document, FILE_NAME);
    if (!file.exists) return null;
    return sanitizeCorpusUpdate(JSON.parse(await file.text()));
  } catch {
    return null;
  }
}

export async function saveCorpusUpdate(rec: CorpusUpdateRecord): Promise<void> {
  const json = JSON.stringify(rec);
  if (Platform.OS === "web") {
    if (typeof localStorage !== "undefined") { try { localStorage.setItem(WEB_KEY, json); } catch { /* quota: keep in memory for this session */ } }
    return;
  }
  const file = new File(Paths.document, FILE_NAME);
  if (!file.exists) file.create({ intermediates: true, overwrite: true });
  await file.write(json);
}
