// Conversation persistence: one JSON file under Paths.document (web: localStorage).
import { File, Paths } from "expo-file-system";
import { Platform } from "react-native";
import { sanitizeThreads, type ThreadRecord } from "../logic/threads.ts";

const FILE_NAME = "biotriage-threads.json";
const WEB_KEY = "biotriage.local.threads.v1";

export async function loadThreads(): Promise<ThreadRecord[]> {
  try {
    if (Platform.OS === "web") {
      const raw = typeof localStorage !== "undefined" ? localStorage.getItem(WEB_KEY) : null;
      return raw ? sanitizeThreads(JSON.parse(raw)) : [];
    }
    const file = new File(Paths.document, FILE_NAME);
    if (!file.exists) return [];
    return sanitizeThreads(JSON.parse(await file.text()));
  } catch {
    return [];
  }
}

export async function saveThreads(threads: ThreadRecord[]): Promise<void> {
  const json = JSON.stringify(threads);
  if (Platform.OS === "web") {
    if (typeof localStorage !== "undefined") localStorage.setItem(WEB_KEY, json);
    return;
  }
  const file = new File(Paths.document, FILE_NAME);
  if (!file.exists) file.create({ intermediates: true, overwrite: true });
  await file.write(json);
}
