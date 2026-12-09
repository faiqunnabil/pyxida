import pg from 'pg'
import type { PoolClient } from 'pg'
import type { Catalog, Category, Opportunity, VerificationOverview } from '../opportunity'
import { crawlIntervalMinutes } from './crawl-config'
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
      SELECT COALESCE((SELECT jsonb_agg(jsonb_build_object(
        'id', id, 'category', category, 'subtype', subtype, 'title', title, 'organization', organization,
        'location', location, 'region', region, 'featured', featured, 'field', field, 'workMode', work_mode, 'description', description,
        'deadline', deadline, 'verifiedAt', verified_at, 'listingUrl', listing_url,
        'applicationUrl', application_url, 'evidence', evidence, 'review', review, 'firstSeenAt', first_seen_at
      ) ORDER BY verified_at DESC, title) FROM active), '[]'::jsonb) AS items,
      (SELECT count(DISTINCT source_key)::int FROM active) AS "sourceCount",
      (SELECT max(finished_at)::text FROM verification_runs WHERE sources_ok > 0) AS "lastRun"
    `)
    return { ...result.rows[0], available: true }
  } catch (error) {
    console.error('PostgreSQL catalogue:', error instanceof Error ? error.message : error)
    return empty
  }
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
          region, featured, description, deadline, verified_at, listing_url, application_url, evidence, field, work_mode, review)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15::jsonb, $16, $17, $18::jsonb)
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
