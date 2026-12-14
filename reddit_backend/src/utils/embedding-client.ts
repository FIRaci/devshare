import { createHash } from "crypto";

const EMBEDDING_SERVICE_URL = process.env.EMBEDDING_SERVICE_URL || "";
const EMBED_TIMEOUT_MS = Number(process.env.EMBED_TIMEOUT_MS || "5000");
const EMBED_BATCH_TIMEOUT_MS = Number(process.env.EMBED_BATCH_TIMEOUT_MS || "30000");

// Hosted BGE-M3 (Cloudflare Workers AI). Preferred when both vars are set: needs no self-hosted server.
const CF_ACCOUNT_ID = process.env.CF_ACCOUNT_ID || "";
const CF_API_TOKEN = process.env.CF_API_TOKEN || "";
const CF_EMBED_URL = `https://api.cloudflare.com/client/v4/accounts/${CF_ACCOUNT_ID}/ai/run/@cf/baai/bge-m3`;

export interface PostSearchableFields {
  title: string;
  content?: string | null;
  tags?: string[];
}

/**
 * Extracts plain searchable text from a post's title, tags, and content
 * (including parsing .ipynb JSON notebook cells if present).
 */
export function buildPostSearchText(post: PostSearchableFields): string {
  const parts: string[] = [];
  if (post.title) parts.push(post.title.trim());
  if (post.tags && post.tags.length > 0) {
    parts.push(post.tags.map((t) => `#${t}`).join(" "));
  }

  const rawContent = (post.content || "").trim();
  if (rawContent) {
    // Handle Jupyter notebook JSON format if content is serialized .ipynb
    if (rawContent.startsWith("{") && rawContent.includes('"cells"')) {
      try {
        const parsed = JSON.parse(rawContent);
        if (Array.isArray(parsed?.cells)) {
          const cellTexts = parsed.cells
            .map((cell: any) =>
              Array.isArray(cell?.source)
                ? cell.source.join("")
                : typeof cell?.source === "string"
                  ? cell.source
                  : ""
            )
            .filter(Boolean);
          parts.push(cellTexts.join("\n"));
        } else {
          parts.push(rawContent);
        }
      } catch {
        parts.push(rawContent);
      }
    } else {
      parts.push(rawContent);
    }
  }

  // Keep within a safe character budget (~24k chars ≈ ~6k-8k tokens)
  return parts.join("\n\n").slice(0, 24000);
}

/**
 * Computes a deterministic SHA-256 hash of the post's searchable text
 * so backfill can skip unchanged posts.
 */
export function computeContentHash(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

/** True when any BGE-M3 provider is configured; otherwise embeddings are skipped silently. */
export function isEmbeddingConfigured(): boolean {
  return Boolean((CF_ACCOUNT_ID && CF_API_TOKEN) || EMBEDDING_SERVICE_URL);
}

/**
 * Calls Cloudflare Workers AI (@cf/baai/bge-m3). The response shape is not documented precisely,
 * so accept {result:{data:[[...]]}} and {data:[[...]]} and validate the vectors.
 */
async function embedBatchCloudflare(texts: string[], timeoutMs: number): Promise<number[][] | null> {
  try {
    const res = await fetch(CF_EMBED_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${CF_API_TOKEN}` },
      body: JSON.stringify({ text: texts }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) {
      console.warn(`[embedding-client] Cloudflare HTTP ${res.status}`);
      return null;
    }
    const body = (await res.json()) as any;
    const data = body?.result?.data ?? body?.data;
    const valid =
      Array.isArray(data) &&
      data.length === texts.length &&
      data.every((v: unknown) => Array.isArray(v) && v.length > 0 && typeof v[0] === "number");
    if (!valid) {
      console.warn("[embedding-client] Unexpected Cloudflare embedding response shape");
      return null;
    }
    return data as number[][];
  } catch (err) {
    console.warn("[embedding-client] Cloudflare embedding failed:", (err as Error).message);
    return null;
  }
}

/**
 * Embeds a batch of texts with BGE-M3: Cloudflare Workers AI when configured,
 * otherwise the self-hosted EMBEDDING_SERVICE_URL. Returns null if unavailable or timed out.
 */
export async function embedBatch(
  texts: string[],
  timeoutMs = EMBED_BATCH_TIMEOUT_MS
): Promise<number[][] | null> {
  if (texts.length === 0) return [];
  if (!isEmbeddingConfigured()) return null;
  if (CF_ACCOUNT_ID && CF_API_TOKEN) return embedBatchCloudflare(texts, timeoutMs);
  try {
    const res = await fetch(`${EMBEDDING_SERVICE_URL}/embed`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ texts }),
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (!res.ok) {
      console.warn(`[embedding-client] HTTP ${res.status} from ${EMBEDDING_SERVICE_URL}/embed`);
      return null;
    }

    const data = (await res.json()) as { embeddings?: number[][] };
    if (!Array.isArray(data.embeddings) || data.embeddings.length !== texts.length) {
      console.warn("[embedding-client] Unexpected embedding response shape");
      return null;
    }

    return data.embeddings;
  } catch (err) {
    console.warn("[embedding-client] Embedding service unavailable:", (err as Error).message);
    return null;
  }
}

/**
 * Embeds a single query or document text using BGE-M3.
 * Returns null if the service is unavailable or times out.
 */
export async function embedText(text: string): Promise<number[] | null> {
  const result = await embedBatch([text], EMBED_TIMEOUT_MS);
  return result ? result[0] : null;
}
