import { createHash } from "crypto";

const EMBEDDING_SERVICE_URL =
  process.env.EMBEDDING_SERVICE_URL || "http://localhost:8001";
const EMBED_TIMEOUT_MS = Number(process.env.EMBED_TIMEOUT_MS || "2000");
const EMBED_BATCH_TIMEOUT_MS = Number(process.env.EMBED_BATCH_TIMEOUT_MS || "30000");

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

/**
 * Calls the BGE-M3 embedding service for a batch of texts.
 * Returns null if the service is unreachable or times out.
 */
export async function embedBatch(
  texts: string[],
  timeoutMs = EMBED_BATCH_TIMEOUT_MS
): Promise<number[][] | null> {
  if (texts.length === 0) return [];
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
