import pg from 'pg'
import type { PoolClient } from 'pg'
import { isFiltered, pageSize, type ListingQuery } from '../listing-search'
import type { Catalog, Category, Listing, Opportunity, VerificationOverview } from '../opportunity'
import { crawlIntervalMinutes } from './crawl-config'
import { searchGroups } from './search-terms'
import type { LlmCache } from './llm'

let pool: pg.Pool | undefined

function hasDatabaseConfig() {
  return Boolean(process.env.DATABASE_URL || process.env.PGHOST)
}

export function database() {
  if (!pool) {
    if (!hasDatabaseConfig()) throw new Error('Set DATABASE_URL or the PG connection variables')
    pool = new pg.Pool({
      connectionString: process.env.DATABASE_URL,
      connectionTimeoutMillis: 4_000,
      statement_timeout: 12_000,
      options: '-c pg_trgm.word_similarity_threshold=0.5',
    })
    pool.on('error', (error) => console.error('PostgreSQL:', error.message))
  }
  return pool
}

export async function closeDatabase() {
  const connection = pool
  pool = undefined
  await connection?.end()
}

const opportunityJson = `jsonb_build_object(
  'id', id, 'category', category, 'subtype', subtype, 'title', title, 'organization', organization,
  'location', location, 'region', region, 'featured', featured, 'field', field, 'workMode', work_mode,
  'openToIndonesia', open_to_indonesia, 'entryLevel', entry_level, 'description', description,
  'deadline', deadline, 'verifiedAt', verified_at, 'listingUrl', listing_url,
  'applicationUrl', application_url, 'evidence', evidence, 'review', review, 'firstSeenAt', first_seen_at
)`

export async function readCatalog(): Promise<Catalog> {
  const empty = { items: [], sourceCount: 0, lastRun: null, available: false }
  if (!hasDatabaseConfig()) return empty
  try {
    const result = await database().query<{ items: Opportunity[]; sourceCount: number; lastRun: string | null }>(`
      WITH active AS MATERIALIZED (
        SELECT DISTINCT ON (lower(title), lower(organization), lower(location))
          opportunities.*, opportunity_sightings.first_seen_at FROM opportunities
        LEFT JOIN opportunity_sightings USING (id)
        WHERE verified_at >= now() - interval '24 hours' AND (deadline IS NULL OR deadline > now())
          AND (category NOT IN ('internship', 'full-time', 'contract', 'conference') OR field IS NOT NULL)
        ORDER BY lower(title), lower(organization), lower(location), verified_at DESC, id
      )
      SELECT COALESCE((SELECT jsonb_agg(${opportunityJson} ORDER BY verified_at DESC, title) FROM active), '[]'::jsonb) AS items,
      (SELECT count(DISTINCT source_key)::int FROM active) AS "sourceCount",
      (SELECT max(finished_at)::text FROM verification_runs WHERE sources_ok > 0) AS "lastRun"
    `)
    return { ...result.rows[0], available: true }
  } catch (error) {
    console.error('PostgreSQL catalogue:', error instanceof Error ? error.message : error)
    return empty
  }
}

const activeListing = `verified_at >= now() - interval '24 hours' AND (deadline IS NULL OR deadline > now())
  AND (category NOT IN ('internship', 'full-time', 'contract', 'conference') OR field IS NOT NULL)`

const listingJson = `jsonb_build_object(
  'id', id, 'category', category, 'subtype', subtype, 'title', title, 'organization', organization,
  'location', location, 'region', region, 'featured', featured, 'field', field, 'workMode', work_mode,
  'description', description, 'deadline', deadline, 'firstSeenAt', first_seen_at
)`

const listingOrder = {
  recent: 'rank DESC, verified_at DESC, title, id',
  deadline: 'deadline ASC NULLS LAST, title, id',
  newest: 'first_seen_at DESC NULLS LAST, title, id',
}

export type ListingPage = {
  items: Listing[]
  total: number
  featured: Listing[]
  lastRun: string | null
  available: boolean
}

/** One page of active listings, matched by full-text search or trigram similarity and ranked by relevance. */
export async function searchListings(query: ListingQuery): Promise<ListingPage> {
  const empty = { items: [], total: 0, featured: [], lastRun: null, available: false }
  if (!hasDatabaseConfig()) return empty
  const term = query.q?.toLowerCase() ?? ''
  const groups = searchGroups(term)
  const dueBy = query.due ? new Date(Date.now() + query.due * 86_400_000) : null
  try {
    const result = await database().query<Omit<ListingPage, 'available'>>(
      `
      WITH matched AS (
        SELECT DISTINCT ON (lower(title), lower(organization), lower(location))
          opportunities.*, opportunity_sightings.first_seen_at,
          CASE WHEN $1 = '' THEN 0
            ELSE ts_rank_cd(search, websearch_to_tsquery('english', $10)) + word_similarity($1, search_text) END AS rank
        FROM opportunities LEFT JOIN opportunity_sightings USING (id)
        WHERE ${activeListing}
          AND ($2::text IS NULL OR category = $2) AND ($3::text IS NULL OR region = $3)
          AND ($4::text IS NULL OR field = $4) AND ($5::text IS NULL OR work_mode = $5 OR ($5 = 'remote-indonesia' AND work_mode = 'remote' AND open_to_indonesia))
          AND ($6::timestamptz IS NULL OR deadline <= $6) AND ($9::text IS NULL OR entry_level)
          AND ($1 = '' OR search @@ websearch_to_tsquery('english', $1) OR (cardinality($8::text[]) > 0 AND NOT EXISTS (
            SELECT 1 FROM unnest($8::text[]) AS word
            WHERE NOT EXISTS (
              SELECT 1 FROM unnest(string_to_array(word, '|')) AS alternative
              WHERE search @@ plainto_tsquery('english', alternative) OR alternative <% search_text
            )
          )))
        ORDER BY lower(title), lower(organization), lower(location), verified_at DESC, id
      )
      SELECT
        (SELECT count(*)::int FROM matched) AS total,
        COALESCE((SELECT jsonb_agg(${listingJson} ORDER BY ${listingOrder[query.sort ?? 'recent']})
          FROM (SELECT * FROM matched ORDER BY ${listingOrder[query.sort ?? 'recent']} LIMIT $7) page), '[]'::jsonb) AS items,
        COALESCE((SELECT jsonb_agg(${listingJson} ORDER BY verified_at DESC, id)
          FROM (SELECT * FROM matched WHERE featured ORDER BY verified_at DESC, id LIMIT 30) top), '[]'::jsonb) AS featured,
        (SELECT max(finished_at)::text FROM verification_runs WHERE sources_ok > 0) AS "lastRun"
      `,
      [
        term,
        query.category ?? null,
        query.region ?? null,
        query.field ?? null,
        query.mode ?? null,
        dueBy,
        query.limit ?? pageSize,
        groups.map((group) => group.join('|')),
        query.level ?? null,
        groups.length ? groups.flat().join(' or ') : term,
      ],
    )
    return { ...result.rows[0], available: true }
  } catch (error) {
    console.error('PostgreSQL listings:', error instanceof Error ? error.message : error)
    return empty
  }
}

/** Active listings among the given ids, in the order given. */
export async function readListingsById(ids: string[]): Promise<Listing[]> {
  if (!hasDatabaseConfig() || !ids.length) return []
  try {
    const result = await database().query<{ items: Listing[] }>(
      `SELECT COALESCE(jsonb_agg(${listingJson} ORDER BY array_position($1::text[], id)), '[]'::jsonb) AS items
       FROM opportunities LEFT JOIN opportunity_sightings USING (id)
       WHERE id = ANY($1::text[]) AND ${activeListing}`,
      [ids],
    )
    return result.rows[0].items
  } catch (error) {
    console.error('PostgreSQL saved listings:', error instanceof Error ? error.message : error)
    return []
  }
}

/** Active listings that share words with a listing's title, same category first. */
export async function readSimilar(id: string): Promise<Listing[]> {
  if (!hasDatabaseConfig()) return []
  try {
    const result = await database().query<{ items: Listing[] }>(
      `
      WITH target AS (
        SELECT id AS target_id, category AS target_category, lower(title) AS target_title,
          lower(organization) AS target_organization,
          (SELECT string_agg(quote_literal(lexeme), ' | ')
            FROM unnest(to_tsvector('english', translate(title, '/', ' '))))::tsquery AS terms
        FROM opportunities WHERE id = $1
      ), ranked AS (
        SELECT DISTINCT ON (lower(title), lower(organization))
          opportunities.*, opportunity_sightings.first_seen_at,
          (category = target_category)::int + ts_rank(search, terms) AS score
        FROM opportunities LEFT JOIN opportunity_sightings USING (id), target
        WHERE ${activeListing} AND id <> target_id AND search @@ terms
          AND NOT (lower(title) = target_title AND lower(organization) = target_organization)
        ORDER BY lower(title), lower(organization), score DESC
      )
      SELECT COALESCE(jsonb_agg(${listingJson} ORDER BY score DESC, id), '[]'::jsonb) AS items
      FROM (SELECT * FROM ranked ORDER BY score DESC, id LIMIT 4) top
      `,
      [id],
    )
    return result.rows[0].items
  } catch (error) {
    console.error('PostgreSQL similar listings:', error instanceof Error ? error.message : error)
    return []
  }
}

/** Full listings for the feeds, narrowed by the same search as the catalogue page. */
export async function readFeedItems(query: ListingQuery, sort: 'newest' | 'deadline') {
  const items = (await readCatalog()).items.filter((item) => !query.category || item.category === query.category)
  if (!isFiltered(query)) return items
  const ids = new Set((await searchListings({ ...query, sort, limit: 300 })).items.map((item) => item.id))
  return items.filter((item) => ids.has(item.id))
}

const quietRuns = 5

export async function readVerificationOverview(): Promise<VerificationOverview> {
  const overview: VerificationOverview = { intervalMinutes: crawlIntervalMinutes(), lastRun: null, quietSources: [] }
  if (!hasDatabaseConfig()) return overview
  try {
    const result = await database().query<NonNullable<VerificationOverview['lastRun']>>(`
      SELECT finished_at::text AS "finishedAt", jsonb_array_length(summary) AS checked, sources_ok AS responded,
        (SELECT coalesce(sum((source ->> 'discovered')::int), 0)::int FROM jsonb_array_elements(summary) AS source)
          AS discovered,
        (SELECT coalesce(sum((source ->> 'verified')::int), 0)::int FROM jsonb_array_elements(summary) AS source)
          AS verified,
        round(extract(epoch FROM finished_at - started_at) / 60)::int AS "durationMinutes",
        (SELECT coalesce(jsonb_agg(jsonb_build_object('source', slow ->> 'source',
            'seconds', round((slow ->> 'durationMs')::numeric / 1000))), '[]'::jsonb)
          FROM (SELECT source AS slow FROM jsonb_array_elements(summary) AS source WHERE source ? 'durationMs'
            ORDER BY (source ->> 'durationMs')::int DESC LIMIT 5) AS slowest) AS "slowestSources"
      FROM verification_runs ORDER BY finished_at DESC, id DESC LIMIT 1
    `)
    overview.lastRun = result.rows[0] ?? null
    const quiet = await database().query<VerificationOverview['quietSources'][number]>(`
      WITH recent AS (SELECT id, summary FROM verification_runs ORDER BY id DESC LIMIT ${quietRuns}),
      checks AS (
        SELECT recent.id, source ->> 'source' AS source, (source ->> 'verified')::int AS verified,
          coalesce(source ->> 'error', (
            SELECT reason.key FROM jsonb_each_text(coalesce(source -> 'rejected', '{}'::jsonb)) AS reason
            ORDER BY reason.value::int DESC LIMIT 1
          )) AS reason
        FROM recent, jsonb_array_elements(recent.summary) AS source
      )
      SELECT source, count(*)::int AS runs, (array_agg(reason ORDER BY id DESC))[1] AS reason
      FROM checks GROUP BY source
      HAVING max(verified) = 0 AND count(*) >= 3 AND max(id) = (SELECT max(id) FROM recent)
      ORDER BY source
    `)
    overview.quietSources = quiet.rows
  } catch (error) {
    console.error('PostgreSQL verification status:', error instanceof Error ? error.message : error)
  }
  return overview
}

/** Active listings first seen since the given time, oldest first. */
export async function readNewListings(since: Date): Promise<Opportunity[]> {
  const result = await database().query<{ items: Opportunity[] }>(
    `SELECT COALESCE(jsonb_agg(${opportunityJson} ORDER BY first_seen_at, title), '[]'::jsonb) AS items
     FROM (SELECT DISTINCT ON (lower(title), lower(organization), lower(location))
             opportunities.*, opportunity_sightings.first_seen_at
           FROM opportunities JOIN opportunity_sightings USING (id)
           WHERE ${activeListing} AND first_seen_at >= $1
           ORDER BY lower(title), lower(organization), lower(location), verified_at DESC, id) AS fresh`,
    [since],
  )
  return result.rows[0].items
}

/** Every stored listing from one source, so the worker can keep those it verified recently. */
export async function readSourceOpportunities(sourceKey: string): Promise<Opportunity[]> {
  const result = await database().query<{ items: Opportunity[] }>(
    `SELECT COALESCE(jsonb_agg(${opportunityJson}), '[]'::jsonb) AS items
     FROM opportunities LEFT JOIN opportunity_sightings USING (id) WHERE source_key = $1`,
    [sourceKey],
  )
  return result.rows[0].items
}

export async function replaceSource(client: PoolClient, sourceKey: string, items: Opportunity[]) {
  await client.query('BEGIN')
  try {
    await client.query('DELETE FROM opportunities WHERE source_key = $1', [sourceKey])
    for (const item of items) {
      await client.query(
        'INSERT INTO opportunity_sightings (id, first_seen_at) VALUES ($1, now()) ON CONFLICT DO NOTHING',
        [item.id],
      )
      await client.query(
        `
        INSERT INTO opportunities (id, source_key, category, subtype, title, organization, location,
          region, featured, description, deadline, verified_at, listing_url, application_url, evidence, field, work_mode, review,
          open_to_indonesia, entry_level)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15::jsonb, $16, $17, $18::jsonb, $19, $20)
        ON CONFLICT DO NOTHING
      `,
        [
          item.id,
          sourceKey,
          item.category,
          item.subtype,
          item.title,
          item.organization,
          item.location,
          item.region,
          item.featured,
          item.description,
          item.deadline,
          item.verifiedAt,
          item.listingUrl,
          item.applicationUrl,
          JSON.stringify(item.evidence),
          item.field,
          item.workMode,
          item.review && JSON.stringify(item.review),
          item.openToIndonesia,
          item.entryLevel,
        ],
      )
    }
    await client.query('COMMIT')
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  }
}

export const llmCache: LlmCache = {
  async get(key) {
    const result = await database().query<{ value: unknown }>(
      "SELECT value FROM llm_cache WHERE key = $1 AND created_at > now() - interval '30 days'",
      [key],
    )
    return result.rows[0]?.value
  },
  async set(key, value) {
    await database().query(
      `INSERT INTO llm_cache (key, value) VALUES ($1, $2::jsonb)
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, created_at = now()`,
      [key, JSON.stringify(value)],
    )
  },
}

export async function pruneLlmCache() {
  await database().query("DELETE FROM llm_cache WHERE created_at < now() - interval '30 days'")
}

export type DiscoveredSource = {
  url: string
  category: Category
  organization: string
  reason: string
  status: 'pending' | 'active' | 'rejected'
  discoveredAt: string
}

export async function listDiscoveredSources(status?: DiscoveredSource['status']) {
  const result = await database().query<DiscoveredSource>(
    `SELECT url, category, organization, reason, status, discovered_at::text AS "discoveredAt"
     FROM discovered_sources WHERE $1::text IS NULL OR status = $1 ORDER BY discovered_at DESC`,
    [status ?? null],
  )
  return result.rows
}

export async function saveDiscoveredSources(sources: Array<Omit<DiscoveredSource, 'discoveredAt'>>) {
  for (const source of sources) {
    await database().query(
      `INSERT INTO discovered_sources (url, category, organization, reason, status)
       VALUES ($1, $2, $3, $4, $5) ON CONFLICT (url) DO NOTHING`,
      [source.url, source.category, source.organization, source.reason, source.status],
    )
  }
}

export async function setDiscoveredStatus(url: string, status: DiscoveredSource['status']) {
  const result = await database().query('UPDATE discovered_sources SET status = $2 WHERE url = $1', [url, status])
  return result.rowCount === 1
}

export async function lastDiscoveryAt() {
  const result = await database().query<{ at: Date | null }>('SELECT max(finished_at) AS at FROM discovery_runs')
  return result.rows[0]?.at ?? null
}

export async function recordDiscoveryRun(found: number) {
  await database().query('INSERT INTO discovery_runs (found) VALUES ($1)', [found])
}
