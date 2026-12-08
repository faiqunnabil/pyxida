import pg from 'pg'
import type { PoolClient } from 'pg'
import type { Catalog, Opportunity, VerificationOverview } from '../opportunity'
import { crawlIntervalMinutes } from './crawl-config'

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
        SELECT * FROM opportunities
        WHERE verified_at >= now() - interval '24 hours' AND (deadline IS NULL OR deadline > now())
          AND (category NOT IN ('internship', 'full-time', 'contract', 'conference') OR field IS NOT NULL)
      )
      SELECT COALESCE((SELECT jsonb_agg(jsonb_build_object(
        'id', id, 'category', category, 'subtype', subtype, 'title', title, 'organization', organization,
        'location', location, 'region', region, 'featured', featured, 'field', field, 'workMode', work_mode, 'description', description,
        'deadline', deadline, 'verifiedAt', verified_at, 'listingUrl', listing_url,
        'applicationUrl', application_url, 'evidence', evidence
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

export async function readVerificationOverview(): Promise<VerificationOverview> {
  const overview: VerificationOverview = { intervalMinutes: crawlIntervalMinutes(), lastRun: null }
  if (!hasDatabaseConfig()) return overview
  try {
    const result = await database().query<NonNullable<VerificationOverview['lastRun']>>(`
      SELECT finished_at::text AS "finishedAt", jsonb_array_length(summary) AS checked, sources_ok AS responded,
        (SELECT coalesce(sum((source ->> 'discovered')::int), 0)::int FROM jsonb_array_elements(summary) AS source)
          AS discovered,
        (SELECT coalesce(sum((source ->> 'verified')::int), 0)::int FROM jsonb_array_elements(summary) AS source)
          AS verified
      FROM verification_runs ORDER BY finished_at DESC, id DESC LIMIT 1
    `)
    overview.lastRun = result.rows[0] ?? null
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
        `
        INSERT INTO opportunities (id, source_key, category, subtype, title, organization, location,
          region, featured, description, deadline, verified_at, listing_url, application_url, evidence, field, work_mode)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15::jsonb, $16, $17)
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
        ],
      )
    }
    await client.query('COMMIT')
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  }
}
