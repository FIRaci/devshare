const SEARCH_SERVICE_URL = (process.env.SEARCH_SERVICE_URL || "").replace(/\/+$/, "");
const SEARCH_API_KEY = process.env.SEARCH_API_KEY || "";
const SEARCH_TIMEOUT_MS = Number(process.env.SEARCH_TIMEOUT_MS || "2500");

export interface RemoteSearchResult {
  postId: string;
  bm25Score: number;
  vectorSimilarity: number | null;
}

export interface RemoteIndexDoc {
  postId: string;
  title: string;
  content?: string | null;
  tags: string[];
  subredditName: string;
}

export function isRemoteSearchEnabled(): boolean {
  return SEARCH_SERVICE_URL.length > 0;
}

function buildHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (SEARCH_API_KEY) {
    headers["X-API-Key"] = SEARCH_API_KEY;
  }
  return headers;
}

/**
 * Queries the standalone search server (BM25 top-50 + BGE-M3 rerank).
 * Returns null if SEARCH_SERVICE_URL is not configured or the request fails.
 */
export async function searchRemote(
  query: string,
  filters?: { subreddit?: string; tag?: string; topK?: number }
): Promise<RemoteSearchResult[] | null> {
  if (!isRemoteSearchEnabled()) return null;

  try {
    const res = await fetch(`${SEARCH_SERVICE_URL}/search`, {
      method: "POST",
      headers: buildHeaders(),
      body: JSON.stringify({
        query,
        subreddit: filters?.subreddit || undefined,
        tag: filters?.tag || undefined,
        top_k: filters?.topK ?? 50,
      }),
      signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
    });

    if (!res.ok) {
      console.warn(`[search-client] HTTP ${res.status} from ${SEARCH_SERVICE_URL}/search`);
      return null;
    }

    const data = (await res.json()) as { results?: RemoteSearchResult[] };
    return Array.isArray(data.results) ? data.results : null;
  } catch (err) {
    console.warn("[search-client] Remote search failed:", (err as Error).message);
    return null;
  }
}

/**
 * Indexes or updates a single post on the standalone search server.
 */
export async function indexRemotePost(doc: RemoteIndexDoc): Promise<boolean> {
  if (!isRemoteSearchEnabled()) return false;

  try {
    const res = await fetch(`${SEARCH_SERVICE_URL}/index`, {
      method: "POST",
      headers: buildHeaders(),
      body: JSON.stringify(doc),
      signal: AbortSignal.timeout(5000),
    });
    return res.ok;
  } catch (err) {
    console.warn(`[search-client] Remote index failed for ${doc.postId}:`, (err as Error).message);
    return false;
  }
}

/**
 * Deletes a post from the standalone search server index.
 */
export async function deleteRemotePost(postId: string): Promise<boolean> {
  if (!isRemoteSearchEnabled()) return false;

  try {
    const res = await fetch(`${SEARCH_SERVICE_URL}/index/${encodeURIComponent(postId)}`, {
      method: "DELETE",
      headers: buildHeaders(),
      signal: AbortSignal.timeout(3000),
    });
    return res.ok;
  } catch (err) {
    console.warn(`[search-client] Remote delete failed for ${postId}:`, (err as Error).message);
    return false;
  }
}
