// App settings persistence (model path, LLM toggle): one JSON file under Paths.document (web: localStorage).
import { File, Paths } from "expo-file-system";
import { Platform } from "react-native";

export interface AppSettings {
  llmEnabled: boolean;
  modelPath: string | null;
  modelName: string | null;
}

const FILE_NAME = "biotriage-settings.json";
const WEB_KEY = "biotriage.local.settings.v1";
export const DEFAULT_SETTINGS: AppSettings = { llmEnabled: false, modelPath: null, modelName: null };

function normalize(data: unknown): AppSettings {
  if (!data || typeof data !== "object") return { ...DEFAULT_SETTINGS };
  const m = data as Record<string, unknown>;
  return {
    llmEnabled: m.llmEnabled === true,
    modelPath: typeof m.modelPath === "string" && m.modelPath.length > 0 ? m.modelPath : null,
    modelName: typeof m.modelName === "string" && m.modelName.length > 0 ? m.modelName : null,
  };
}

export async function loadSettings(): Promise<AppSettings> {
  try {
    if (Platform.OS === "web") {
      const raw = typeof localStorage !== "undefined" ? localStorage.getItem(WEB_KEY) : null;
      return raw ? normalize(JSON.parse(raw)) : { ...DEFAULT_SETTINGS };
    }
    const file = new File(Paths.document, FILE_NAME);
    if (!file.exists) return { ...DEFAULT_SETTINGS };
    return normalize(JSON.parse(await file.text()));
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export async function saveSettings(s: AppSettings): Promise<void> {
  const json = JSON.stringify(s);
  if (Platform.OS === "web") {
    if (typeof localStorage !== "undefined") localStorage.setItem(WEB_KEY, json);
    return;
  }
  const file = new File(Paths.document, FILE_NAME);
  if (!file.exists) file.create({ intermediates: true, overwrite: true });
  await file.write(json);
}
