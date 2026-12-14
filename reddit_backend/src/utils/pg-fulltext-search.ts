import { pool } from "../db";
import { tokenize } from "./bm25-search";

/**
 * Postgres-native search: accent-insensitive full-text (unaccent + tsvector, prefix terms)
 * plus typo tolerance (pg_trgm on the title). Runs inside the database, so it needs no
 * extra server, no API and no in-process index; data survives restarts.
 *
 * Prisma `db push` does not know these objects and may drop the indexes, so
 * ensureFullTextSearch() is idempotent and runs on every boot after `db push`.
 */

export interface FullTextCandidate {
  postId: string;
  score: number;
}

let ready = false;

const TITLE_NORM = `lower(devshare_unaccent(p.title))`;
const DOC_TSV = `devshare_post_tsv(p.title, p.tags, p.content)`;

/**
 * Creates extensions, immutable helper functions and indexes (all IF NOT EXISTS / OR REPLACE).
 * On failure (e.g. no permission for CREATE EXTENSION) search keeps using the in-memory BM25 fallback.
 */
export async function ensureFullTextSearch(): Promise<boolean> {
  try {
    await pool.query(`CREATE EXTENSION IF NOT EXISTS unaccent`);
    await pool.query(`CREATE EXTENSION IF NOT EXISTS pg_trgm`);
    // unaccent() is only STABLE; wrap it so it can be used in index expressions.
    await pool.query(`
      CREATE OR REPLACE FUNCTION devshare_unaccent(t text) RETURNS text AS $$
        SELECT public.unaccent('public.unaccent'::regdictionary,
                 replace(replace(coalesce(t, ''), 'đ', 'd'), 'Đ', 'D'))
      $$ LANGUAGE sql IMMUTABLE PARALLEL SAFE`);
    // Weights mirror the old BM25 index: title > tags > body (capped to keep the index small).
    await pool.query(`
      CREATE OR REPLACE FUNCTION devshare_post_tsv(title text, tags text[], content text) RETURNS tsvector AS $$
        SELECT setweight(to_tsvector('simple', devshare_unaccent(title)), 'A')
            || setweight(to_tsvector('simple', devshare_unaccent(array_to_string(tags, ' '))), 'B')
            || setweight(to_tsvector('simple', devshare_unaccent(left(coalesce(content, ''), 20000))), 'C')
      $$ LANGUAGE sql IMMUTABLE PARALLEL SAFE`);
    await pool.query(
      `CREATE INDEX IF NOT EXISTS post_fts_idx ON "Post" USING GIN (devshare_post_tsv(title, tags, content))`
    );
    await pool.query(
      `CREATE INDEX IF NOT EXISTS post_title_trgm_idx ON "Post" USING GIN (lower(devshare_unaccent(title)) gin_trgm_ops)`
    );
    ready = true;
    console.log("[fulltext-search] Postgres full-text search ready");
  } catch (err) {
    ready = false;
    console.warn("[fulltext-search] Unavailable, falling back to in-memory BM25:", (err as Error).message);
  }
  return ready;
}

/** Builds a prefix-OR tsquery string from folded alphanumeric tokens (safe: letters/digits only). */
export function buildTsQuery(tokens: string[]): string {
  return tokens
    .filter((t) => t.length >= 2) // single characters only add noise
    .slice(0, 12)
    .map((t) => (t.length >= 3 ? `${t}:*` : t))
    .join(" | ");
}

/**
 * Top 50 approved posts for the query, or null when full-text search is unavailable
 * (caller then falls back to BM25).
 */
export async function searchFullText(
  query: string,
  filters?: { subreddit?: string; tag?: string; visiblePrivateSubIds?: Set<string>; includeAllPrivate?: boolean }
): Promise<FullTextCandidate[] | null> {
  if (!ready) return null;
  const tokens = tokenize(query).filter((t) => t.length >= 2);
  if (tokens.length === 0) return [];

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    // Lower trigram threshold (default 0.6) so small typos still match; transaction-local.
    await client.query(`SELECT set_config('pg_trgm.word_similarity_threshold', '0.45', true)`);
    const { rows } = await client.query(
      `WITH q AS (SELECT to_tsquery('simple', $1) AS tsq, $2::text AS qn)
       SELECT p.id AS "postId",
              ts_rank_cd(${DOC_TSV}, q.tsq, 32) + 0.5 * word_similarity(q.qn, ${TITLE_NORM}) AS score
         FROM "Post" p
         JOIN "Subreddit" s ON s.id = p."subredditId", q
        WHERE p.status = 'APPROVED'
          AND (${DOC_TSV} @@ q.tsq OR q.qn <% ${TITLE_NORM})
          AND ($3::text IS NULL OR s.name = $3)
          AND ($4::text IS NULL OR $4 = ANY(p.tags))
          AND ($5::boolean OR s."isPrivate" = false OR s.id = ANY($6::text[]))
        ORDER BY score DESC
        LIMIT 50`,
      [
        buildTsQuery(tokens),
        tokens.join(" "),
        filters?.subreddit?.trim() || null,
        filters?.tag?.trim() || null,
        !!filters?.includeAllPrivate,
        Array.from(filters?.visiblePrivateSubIds ?? []),
      ]
    );
    await client.query("COMMIT");
    return rows.map((r) => ({ postId: r.postId as string, score: Number(r.score) }));
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    console.warn("[fulltext-search] Query failed, falling back to BM25:", (err as Error).message);
    return null;
  } finally {
    client.release();
  }
}
