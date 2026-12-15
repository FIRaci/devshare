/**
 * Minimal Google Gemini REST client (generateContent with function calling).
 * Needs GEMINI_API_KEY. The model is overridable with GEMINI_MODEL (use it if Google renames or retires the default).
 */
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || "";
export const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
const GEMINI_TIMEOUT_MS = Number(process.env.GEMINI_TIMEOUT_MS || "30000");

export interface GeminiPart {
  text?: string;
  functionCall?: { name: string; args?: Record<string, unknown> };
  functionResponse?: { name: string; response: Record<string, unknown> };
  [extra: string]: unknown; // keep provider fields (e.g. thought signatures) when echoing history back
}

export interface GeminiContent {
  role: "user" | "model";
  parts: GeminiPart[];
}

export interface GeminiToolDeclaration {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export function isGeminiConfigured(): boolean {
  return GEMINI_API_KEY.length > 0;
}

/** Returns the model's content (parts exactly as received, so they can be appended to the history). */
export async function geminiGenerate(opts: {
  system: string;
  contents: GeminiContent[];
  tools?: GeminiToolDeclaration[];
  signal?: AbortSignal;
}): Promise<GeminiContent> {
  const body: Record<string, unknown> = {
    systemInstruction: { parts: [{ text: opts.system }] },
    contents: opts.contents,
    generationConfig: { temperature: 0.4, maxOutputTokens: 2048 },
  };
  if (opts.tools?.length) {
    body.tools = [{ functionDeclarations: opts.tools }];
    body.toolConfig = { functionCallingConfig: { mode: "AUTO" } };
  }

  const timeout = AbortSignal.timeout(GEMINI_TIMEOUT_MS);
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(GEMINI_MODEL)}:generateContent`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": GEMINI_API_KEY },
      body: JSON.stringify(body),
      signal: opts.signal ? AbortSignal.any([opts.signal, timeout]) : timeout,
    }
  );

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`Gemini HTTP ${res.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`);
  }

  const data = (await res.json()) as any;
  const content = data?.candidates?.[0]?.content;
  if (!content || !Array.isArray(content.parts)) {
    const reason = data?.promptFeedback?.blockReason || data?.candidates?.[0]?.finishReason || "empty response";
    throw new Error(`Gemini returned no content (${reason})`);
  }
  return { role: "model", parts: content.parts as GeminiPart[] };
}
