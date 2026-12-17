import type { LlmMessage } from "./prompt.ts";

export interface LocalLlmProvider {
  readonly kind: "native" | "web";
  isSupported(): boolean;
  isLoaded(): boolean;
  load(modelPath: string): Promise<void>;
  unload(): Promise<void>;
  generate(messages: LlmMessage[], onToken?: (token: string) => void): Promise<string>;
  /** Ask a running generate() to finish early; it resolves with the partial text. */
  stop(): Promise<void>;
}
