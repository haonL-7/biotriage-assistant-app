// UI state hooks: the user's memory library (import / delete / persist) and the on-device LLM (settings / load / unload).
import * as DocumentPicker from "expo-document-picker";
import { Directory, File, Paths } from "expo-file-system";
import { useCallback, useEffect, useRef, useState } from "react";
import { Platform } from "react-native";
import type { MemoryDoc } from "../core/memory.ts";
import type { CorpusDoc } from "../core/types.ts";
import { llmProvider } from "../llm/provider";
import { friendlyLlmError } from "../llm/output.ts";
import { isGgufFile } from "../llm/prompt.ts";
import { parseImportFile } from "../logic/importParser.ts";
import { loadMemoryDocs, saveMemoryDocs } from "../storage/memoryStore.ts";
import { fileNameForPreset, type InstalledModel, type ModelPreset } from "../logic/models.ts";
import { CORPUS_FILES, corpusUrls, extractDocs, mergeCorpusDocs, aellaManifestUrls, aellaShardUrls, parseAellaManifest, type AellaInfo, type AellaManifest } from "../logic/corpusUpdate.ts";
import { loadCorpusUpdate, saveCorpusUpdate } from "../storage/corpusStore.ts";
import { getCorpusDocs, getCorpusStats, setCorpusSnapshot } from "../data/corpus.ts";
import { DEFAULT_SETTINGS, loadSettings, saveSettings, type AppSettings } from "../storage/settings.ts";
import { animateLayout } from "./components.tsx";

/* ------------------------------------------------------------------ memory */

export type MessageTone = "success" | "warn" | "error";
export interface LibraryMessage { tone: MessageTone; text: string }

function decodeBase64Utf8(b64: string): string {
  const bin = atob(b64);
  const bytes = Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
  return new TextDecoder("utf-8").decode(bytes);
}

async function readAssetText(asset: DocumentPicker.DocumentPickerAsset): Promise<string> {
  if (Platform.OS === "web" && asset.file) return await asset.file.text();
  if (asset.uri.startsWith("data:")) return decodeBase64Utf8(asset.uri.slice(asset.uri.indexOf(",") + 1));
  return await new File(asset.uri).text();
}

function errMsg(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

export function useMemoryLibrary() {
  const [docs, setDocs] = useState<MemoryDoc[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<LibraryMessage | null>(null);
  const docsRef = useRef<MemoryDoc[]>([]);

  useEffect(() => {
    let alive = true;
    loadMemoryDocs().then((d) => {
      if (!alive) return;
      docsRef.current = d;
      setDocs(d);
      setLoaded(true);
    });
    return () => { alive = false; };
  }, []);

  const persist = useCallback(async (next: MemoryDoc[]): Promise<boolean> => {
    animateLayout();
    docsRef.current = next;
    setDocs(next);
    try {
      await saveMemoryDocs(next);
      return true;
    } catch (e) {
      setMessage({ tone: "error", text: "已更新列表，但保存到本机失败：" + errMsg(e) });
      return false;
    }
  }, []);

  const importFiles = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    try {
      const result = await DocumentPicker.getDocumentAsync({ type: ["text/*", "application/json"], multiple: true, copyToCacheDirectory: true });
      if (result.canceled) return;
      const added: MemoryDoc[] = [];
      const errors: string[] = [];
      let skipped = 0;
      for (const asset of result.assets) {
        try {
          const parsed = parseImportFile(asset.name, await readAssetText(asset), { now: Date.now() });
          if (parsed.error) {
            errors.push(asset.name + "：" + parsed.error);
            continue;
          }
          added.push(...parsed.docs);
          skipped += parsed.skipped;
        } catch (e) {
          errors.push(asset.name + "：读取失败（" + errMsg(e) + "）");
        }
      }
      const saved = added.length ? await persist([...docsRef.current, ...added]) : true;
      if (!saved) return; // persist() already set the error message
      const bits: string[] = [];
      if (added.length) bits.push("已导入 " + added.length + " 条资料");
      if (skipped) bits.push("跳过 " + skipped + " 条无效条目");
      if (errors.length) bits.push("未导入：" + errors.join("；"));
      const tone: MessageTone = !added.length ? "error" : errors.length || skipped ? "warn" : "success";
      setMessage({ tone, text: bits.length ? bits.join("；") : "未导入任何内容" });
    } catch (e) {
      setMessage({ tone: "error", text: "选择文件失败：" + errMsg(e) });
    } finally {
      setBusy(false);
    }
  }, [busy, persist]);

  const removeDoc = useCallback(async (id: string) => {
    setMessage(null);
    await persist(docsRef.current.filter((d) => d.id !== id));
  }, [persist]);

  return { docs, loaded, busy, message, importFiles, removeDoc, clearMessage: () => setMessage(null) };
}

export type MemoryLibrary = ReturnType<typeof useMemoryLibrary>;

/* --------------------------------------------------------------------- llm */

export type LlmStatus = "idle" | "copying" | "loading" | "ready" | "error";

export function useLocalLlm() {
  const supported = llmProvider.isSupported();
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [status, setStatus] = useState<LlmStatus>(() => (llmProvider.isLoaded() ? "ready" : "idle"));
  const [error, setError] = useState<string | null>(null);
  const settingsRef = useRef<AppSettings>(DEFAULT_SETTINGS);
  const [installed, setInstalled] = useState<InstalledModel[]>([]);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadMsg, setDownloadMsg] = useState<string | null>(null);

  const updateSettings = useCallback(async (patch: Partial<AppSettings>) => {
    const next = { ...settingsRef.current, ...patch };
    settingsRef.current = next;
    setSettings(next);
    try { await saveSettings(next); } catch { /* keep in-memory value */ }
  }, []);

  /** Load a model; on failure the toggle is switched off so we don't retry a broken file every launch. */
  const loadModel = useCallback(async (modelPath: string): Promise<boolean> => {
    setStatus("loading");
    setError(null);
    try {
      await llmProvider.load(modelPath);
      setStatus("ready");
      return true;
    } catch (e) {
      setStatus("error");
      setError(friendlyLlmError(e, "load"));
      if (settingsRef.current.llmEnabled) await updateSettings({ llmEnabled: false });
      return false;
    }
  }, [updateSettings]);

  useEffect(() => {
    let alive = true;
    (async () => {
      const s = await loadSettings();
      if (!alive) return;
      settingsRef.current = s;
      setSettings(s);
      if (llmProvider.isLoaded()) setStatus("ready");
      else if (s.llmEnabled && s.modelPath && llmProvider.isSupported()) await loadModel(s.modelPath);
    })();
    return () => { alive = false; };
  }, [loadModel]);

  const pickModel = useCallback(async () => {
    setError(null);
    try {
      const res = await DocumentPicker.getDocumentAsync({ type: "*/*", multiple: false, copyToCacheDirectory: true });
      if (res.canceled || !res.assets || res.assets.length === 0) return;
      const asset = res.assets[0];
      if (!isGgufFile(asset.name)) {
        setError("请选择 .gguf 模型文件（如 Qwen3-0.6B Q4_K_M）");
        return;
      }
      // Persist the GGUF into the app's document dir (picked URIs live in cache and may be evicted).
      let modelPath = asset.uri;
      if (Platform.OS !== "web") {
        setStatus("copying");
        try {
          const src = new File(asset.uri);
          const dir = new Directory(Paths.document, "models");
          if (!dir.exists) dir.create({ intermediates: true });
          const dest = new File(dir, asset.name);
          if (src.uri !== dest.uri) await src.copy(dest, { overwrite: true });
          modelPath = dest.uri;
        } catch {
          modelPath = asset.uri;
        }
      }
      await updateSettings({ modelPath, modelName: asset.name });
      await loadModel(modelPath);
    } catch (e) {
      setStatus(llmProvider.isLoaded() ? "ready" : "error");
      setError(friendlyLlmError(e, "load"));
    }
  }, [loadModel, updateSettings]);

  const refreshInstalled = useCallback(async () => {
    if (Platform.OS === "web") return;
    try {
      const dir = new Directory(Paths.document, "models");
      if (!dir.exists) { setInstalled([]); return; }
      const entries = dir.list();
      const list: InstalledModel[] = [];
      for (const e of entries) {
        const name = (e as { name?: string }).name ?? "";
        if (!/\.gguf$/i.test(name)) continue;
        const f = e as unknown as File;
        list.push({ name, path: f.uri, sizeBytes: typeof f.size === "number" ? f.size : 0 });
      }
      list.sort((a, b) => b.sizeBytes - a.sizeBytes);
      setInstalled(list);
    } catch { setInstalled([]); }
  }, []);

  useEffect(() => { void refreshInstalled(); }, [refreshInstalled]);

  const downloadModel = useCallback(async (preset: ModelPreset) => {
    if (downloadingId || Platform.OS === "web") return;
    setDownloadingId(preset.id);
    setDownloadMsg(null);
    setError(null);
    try {
      const dir = new Directory(Paths.document, "models");
      if (!dir.exists) dir.create({ intermediates: true });
      const dest = new File(dir, fileNameForPreset(preset));
      const file = await File.downloadFileAsync(preset.url, dest, { idempotent: true });
      await refreshInstalled();
      await updateSettings({ modelPath: file.uri, modelName: file.name });
      await loadModel(file.uri);
    } catch (e) {
      setDownloadMsg("下载失败：" + errMsg(e) + "（可检查网络后重试，或用「选择 .gguf 模型」手动导入）");
    } finally {
      setDownloadingId(null);
    }
  }, [downloadingId, loadModel, refreshInstalled, updateSettings]);

  const deleteInstalledModel = useCallback(async (m: InstalledModel) => {
    try {
      const f = new File(m.path);
      if (f.exists) f.delete();
      if (settingsRef.current.modelPath === m.path) {
        await llmProvider.unload().catch(() => {});
        setStatus("idle");
        await updateSettings({ llmEnabled: false, modelPath: null, modelName: null });
      }
      await refreshInstalled();
    } catch (e) {
      setError("删除模型失败：" + errMsg(e));
    }
  }, [refreshInstalled, updateSettings]);

  const selectInstalled = useCallback(async (m: InstalledModel) => {
    await updateSettings({ modelPath: m.path, modelName: m.name });
    await loadModel(m.path);
  }, [loadModel, updateSettings]);

  const toggle = useCallback(async () => {
    const enable = !settingsRef.current.llmEnabled;
    await updateSettings({ llmEnabled: enable });
    if (enable && !llmProvider.isLoaded() && settingsRef.current.modelPath) await loadModel(settingsRef.current.modelPath);
  }, [loadModel, updateSettings]);

  const unload = useCallback(async () => {
    await llmProvider.unload();
    setStatus("idle");
    setError(null);
    await updateSettings({ llmEnabled: false });
  }, [updateSettings]);

  /** True when the next answer should be generated by the on-device model. */
  const isActive = useCallback(() => settingsRef.current.llmEnabled && llmProvider.isLoaded(), []);

  return { supported, settings, status, error, pickModel, toggle, unload, isActive, selectInstalled, refreshInstalled, downloadModel, deleteInstalledModel, installedModels: installed, downloadingId, downloadMsg, busy: status === "loading" || status === "copying" };
}

export type LocalLlm = ReturnType<typeof useLocalLlm>;

/* --------------------------------------------------------------- corpus */

export type CorpusUpdateStatus = "idle" | "loading" | "updating" | "done" | "error";

async function fetchJsonWithTimeout(url: string, ms: number): Promise<unknown> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error("HTTP " + res.status);
    return await res.json();
  } finally { clearTimeout(timer); }
}

export function useCorpusUpdate() {
  const [stats, setStats] = useState(getCorpusStats);
  const [status, setStatus] = useState<CorpusUpdateStatus>("loading");
  const [message, setMessage] = useState<string | null>(null);
  const busyRef = useRef(false);
  const aellaRef = useRef<AellaInfo | undefined>(undefined);
  const [aella, setAella] = useState<AellaInfo | undefined>(undefined);
  const [aellaBusy, setAellaBusy] = useState(false);
  const aellaBusyRef = useRef(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      const rec = await loadCorpusUpdate();
      if (!alive) return;
      if (rec) {
        setCorpusSnapshot(rec.docs, rec.updatedAt);
        if (rec.aella) { aellaRef.current = rec.aella; setAella(rec.aella); }
      }
      setStats(getCorpusStats());
      setStatus("idle");
    })();
    return () => { alive = false; };
  }, []);

  const update = useCallback(async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setStatus("updating");
    setMessage("正在从 bioTriage-data 仓库拉取语料…");
    try {
      const base = getCorpusDocs();
      const updates: CorpusDoc[] = [];
      let failed = 0;
      for (const file of CORPUS_FILES) {
        let got = false;
        for (const url of corpusUrls(file)) {
          try {
            const docs = extractDocs(await fetchJsonWithTimeout(url, 20000));
            if (docs.length) { updates.push(...docs); got = true; break; }
          } catch { /* try next mirror */ }
        }
        if (!got) failed += 1;
      }
      if (!updates.length) throw new Error("全部镜像都不可达");
      const merged = mergeCorpusDocs(base, updates);
      const now = Date.now();
      await saveCorpusUpdate({ updatedAt: now, docs: merged, aella: aellaRef.current });
      setCorpusSnapshot(merged, now);
      setStats(getCorpusStats());
      setStatus("done");
      setMessage("语料已更新：共 " + merged.length + " 篇" + (failed ? "（" + failed + " 个领域拉取失败，保留旧数据）" : ""));
    } catch (e) {
      setStatus("error");
      setMessage("更新失败：" + errMsg(e) + "（仍在使用本地已有语料）");
    } finally { busyRef.current = false; }
  }, []);

  const installAella = useCallback(async () => {
    if (aellaBusyRef.current || busyRef.current) return;
    aellaBusyRef.current = true;
    setAellaBusy(true);
    setMessage("正在读取 Aella 扩展清单…");
    try {
      let manifest: AellaManifest | null = null;
      for (const url of aellaManifestUrls()) {
        try { manifest = parseAellaManifest(await fetchJsonWithTimeout(url, 20000)); if (manifest) break; } catch { /* next mirror */ }
      }
      if (!manifest) throw new Error("Aella 扩展清单不可达");
      const updates: CorpusDoc[] = [];
      for (let i = 0; i < manifest.shards.length; i++) {
        const sh = manifest.shards[i];
        setMessage("正在下载 Aella 扩展 " + (i + 1) + "/" + manifest.shards.length + " …");
        let ok = false;
        for (const url of aellaShardUrls(sh.name)) {
          try {
            const docs = extractDocs(await fetchJsonWithTimeout(url, 30000));
            if (docs.length) { updates.push(...docs); ok = true; break; }
          } catch { /* next mirror */ }
        }
        if (!ok) throw new Error("分片 " + sh.name + " 下载失败");
      }
      const merged = mergeCorpusDocs(getCorpusDocs(), updates);
      const now = Date.now();
      const info = { total: manifest.total || updates.length, updatedAt: now };
      await saveCorpusUpdate({ updatedAt: now, docs: merged, aella: info });
      aellaRef.current = info;
      setAella(info);
      setCorpusSnapshot(merged, now);
      setStats(getCorpusStats());
      setMessage("Aella 扩展已安装：" + updates.length + " 篇（语料共 " + merged.length + " 篇）");
    } catch (e) {
      setMessage("Aella 扩展下载失败：" + errMsg(e));
    } finally {
      aellaBusyRef.current = false;
      setAellaBusy(false);
    }
  }, []);

  return { stats, status, message, update, aella, aellaBusy, installAella };
}
export type CorpusUpdate = ReturnType<typeof useCorpusUpdate>;
