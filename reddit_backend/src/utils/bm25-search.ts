import { db } from "../db";
import { buildPostSearchText } from "./embedding-client";

export interface Bm25Candidate {
  postId: string;
  bm25Score: number;
}

interface IndexedDoc {
  postId: string;
  subredditId: string;
  subredditName: string;
  isPrivate: boolean;
  tags: string[];
  tf: Map<string, number>;
  length: number;
}

const K1 = 1.5;
const B = 0.75;
const INDEX_TTL_MS = 30_000;

let cachedDocs: IndexedDoc[] = [];
let cachedIdf: Map<string, number> = new Map();
let cachedAvgDl = 1;
let lastBuiltAt = 0;

/**
 * Tokenizes text into lowercase Unicode word/number tokens with diacritics folded
 * (so "hoc" matches "học"; "đ" -> "d").
 */
export function tokenize(text: string): string[] {
  if (!text) return [];
  const folded = text.toLowerCase().normalize("NFD").replace(/\p{M}+/gu, "").replace(/đ/g, "d");
  return folded.match(/[\p{L}\p{N}]+/gu) || [];
}

/**
 * Invalidates the in-memory BM25 index so the next search rebuilds it.
 */
export function invalidateBm25Index(): void {
  lastBuiltAt = 0;
}

async function ensureBm25Index(): Promise<void> {
  if (Date.now() - lastBuiltAt < INDEX_TTL_MS && cachedDocs.length > 0) {
    return;
  }

  const posts = await db.post.findMany({
    where: { status: "APPROVED" },
    select: {
      id: true,
      title: true,
      content: true,
      tags: true,
      subreddit: { select: { id: true, name: true, isPrivate: true } },
    },
  });

  const docs: IndexedDoc[] = [];
  const df = new Map<string, number>();
  let totalLength = 0;

  for (const post of posts) {
    const tf = new Map<string, number>();

    const addTokens = (tokens: string[], weight: number) => {
      for (const tok of tokens) {
        tf.set(tok, (tf.get(tok) || 0) + weight);
      }
    };

    addTokens(tokenize(post.title), 3);
    addTokens(tokenize((post.tags || []).join(" ")), 2);
    const bodyText = buildPostSearchText({ title: "", content: post.content, tags: [] });
    addTokens(tokenize(bodyText), 1);

    let length = 0;
    for (const [term, count] of tf.entries()) {
      length += count;
      df.set(term, (df.get(term) || 0) + 1);
    }

    totalLength += length;
    docs.push({
      postId: post.id,
      subredditId: post.subreddit.id,
      subredditName: post.subreddit.name,
      isPrivate: post.subreddit.isPrivate,
      tags: post.tags || [],
      tf,
      length,
    });
  }

  const N = docs.length || 1;
  const idf = new Map<string, number>();
  for (const [term, freq] of df.entries()) {
    idf.set(term, Math.log(1 + (N - freq + 0.5) / (freq + 0.5)));
  }

  cachedDocs = docs;
  cachedIdf = idf;
  cachedAvgDl = totalLength / N || 1;
  lastBuiltAt = Date.now();
}

/**
 * Retrieves the top 50 post candidates scored by Okapi BM25.
 */
export async function getTop50Bm25Candidates(
  query: string,
  filters?: { subreddit?: string; tag?: string; visiblePrivateSubIds?: Set<string>; includeAllPrivate?: boolean }
): Promise<Bm25Candidate[]> {
  const queryTokens = tokenize(query);
  if (queryTokens.length === 0) return [];

  await ensureBm25Index();

  const subredditFilter = filters?.subreddit?.trim();
  const tagFilter = filters?.tag?.trim();
  const scored: Bm25Candidate[] = [];

  for (const doc of cachedDocs) {
    if (doc.isPrivate && !filters?.includeAllPrivate && !filters?.visiblePrivateSubIds?.has(doc.subredditId)) {
      continue;
    }
    if (subredditFilter && doc.subredditName !== subredditFilter) continue;
    if (tagFilter && !doc.tags.includes(tagFilter)) continue;

    let score = 0;
    for (const term of queryTokens) {
      let termFreq = doc.tf.get(term);
      let matched = term;
      let weight = 1;
      // Prefix fallback ("reac" -> "react", "react" -> "reactjs") at half weight
      if (!termFreq && term.length >= 3) {
        for (const [docTerm, count] of doc.tf) {
          if (docTerm.startsWith(term) && count > (termFreq || 0)) {
            termFreq = count;
            matched = docTerm;
            weight = 0.5;
          }
        }
      }
      if (!termFreq) continue;
      const idf = (cachedIdf.get(matched) || 0) * weight;
      const denom = termFreq + K1 * (1 - B + B * (doc.length / cachedAvgDl));
      score += idf * ((termFreq * (K1 + 1)) / denom);
    }

    if (score > 0) {
      scored.push({ postId: doc.postId, bm25Score: score });
    }
  }

  scored.sort((a, b) => b.bm25Score - a.bm25Score);
  return scored.slice(0, 50);
}
