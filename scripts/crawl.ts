import { setTimeout as wait } from 'node:timers/promises'
import { crawlIntervalMinutes } from '../src/server/crawl-config'
import { officialPages, officialPageSource, sourceKey } from '../src/server/ai-pages'
import {
  closeDatabase,
  database,
  lastDiscoveryAt,
  listDiscoveredSources,
  llmCache,
  pruneLlmCache,
  readNewListings,
  readSourceOpportunities,
  recordDiscoveryRun,
  replaceSource,
  saveDiscoveredSources,
} from '../src/server/db'
import { feedSources } from '../src/server/feeds'
import { discordConfig, newListingMessages, postDiscord, sourceAlert, sourceChanges } from '../src/server/discord'
import type { SourceStatus } from '../src/server/discord'
import { createCrawler, CrawlError } from '../src/server/http'
import type { Crawler } from '../src/server/http'
import { jobSources, loadRegistry } from '../src/server/jobs'
import { llmConfig } from '../src/server/llm'
import { programSources } from '../src/server/programs'
import { review } from '../src/server/review'
import { discoverSources } from '../src/server/source-discovery'
import { opportunityId, recentlyVerified, verifyCandidate } from '../src/server/verify'
import type { Opportunity } from '../src/opportunity'

const discoveryIntervalMs = 7 * 86_400_000
const parallelSources = 8
const watch = process.argv.includes('--watch')
const interval = crawlIntervalMinutes()
const shutdown = new AbortController()
const stop = () => shutdown.abort()
process.once('SIGINT', stop)
process.once('SIGTERM', stop)

async function aiSources(crawler: Crawler) {
  if (!llmConfig()) return []
  const last = await lastDiscoveryAt()
  if (!last || Date.now() - last.getTime() > discoveryIntervalMs) {
    try {
      const known = new Set((await listDiscoveredSources()).map((source) => source.url))
      const found = await discoverSources(crawler, known, { cache: llmCache })
      await saveDiscoveredSources(found)
      await recordDiscoveryRun(found.length)
      console.log(JSON.stringify({ event: 'sources_discovered', found: found.length }))
    } catch (error) {
      console.error('Source discovery:', error instanceof Error ? error.message : error)
      // A failed run also waits a week, so it does not spend the daily quota on every crawl.
      await recordDiscoveryRun(0)
    }
  }
  const discovered = (await listDiscoveredSources('active')).map((source) => ({
    url: source.url,
    organization: source.organization,
    categories: [source.category],
  }))
  const pages = new Map([...discovered, ...officialPages].map((page) => [sourceKey(page.url), page]))
  return [...pages.values()].map((page) => officialPageSource(page, { cache: llmCache }))
}

async function announce(history: SourceStatus[][], summary: SourceStatus[], startedAt: Date) {
  const discord = discordConfig()
  for (const name of discord.invalid) console.error(`${name} is not a Discord webhook URL, so it is not used.`)
  try {
    // The first crawl finds the whole catalogue at once, so only later crawls announce new listings.
    if (discord.listings && history.length)
      for (const message of newListingMessages(await readNewListings(startedAt), discord.origin))
        await postDiscord(discord.listings, message)
    const [previous = [], earlier = []] = history
    const alert = sourceAlert(sourceChanges(earlier, previous, summary))
    if (discord.alerts && alert) await postDiscord(discord.alerts, alert)
  } catch (error) {
    console.error('Discord:', error instanceof Error ? error.message : error)
  }
}

async function crawl() {
  const client = await database().connect()
  try {
    const lock = await client.query<{ acquired: boolean }>('SELECT pg_try_advisory_lock(483219764) AS acquired')
    if (!lock.rows[0].acquired) {
      console.log('Another worker is checking the sources.')
      return
    }

    const startedAt = new Date()
    const crawler = createCrawler()
    const boards = await loadRegistry()
    console.log(JSON.stringify({ event: 'registry_loaded', boards: boards.length }))
    const sources = [...jobSources(boards), ...feedSources, ...programSources, ...(await aiSources(crawler))]
    const summary: Array<Omit<Awaited<ReturnType<typeof scanSource>>, 'verified'> & { verified: number }> = []
    let next = 0
    let saved = Promise.resolve()
    const scanSource = async (source: (typeof sources)[number]) => {
      const rejected: Record<string, number> = {}
      const began = performance.now()
      let reused = 0
      try {
        const candidates = await source.discover(crawler)
        const known = new Map((await readSourceOpportunities(source.key)).map((item) => [item.id, item]))
        const verified: Opportunity[] = []
        for (let index = 0; index < candidates.length; index += 6) {
          await Promise.all(
            candidates.slice(index, index + 6).map(async (candidate) => {
              const previous = known.get(opportunityId(candidate.key))
              if (previous && recentlyVerified(previous)) {
                verified.push(previous)
                reused += 1
                return
              }
              try {
                const { opportunity, text } = await verifyCandidate(candidate, crawler)
                verified.push(
                  await review(opportunity, text, { needsEmployment: candidate.needsEmployment, cache: llmCache }),
                )
              } catch (error) {
                const reason = error instanceof CrawlError ? error.reason : 'response could not be processed'
                rejected[reason] = (rejected[reason] ?? 0) + 1
              }
            }),
          )
        }
        return {
          source: source.key,
          status: 'ok' as const,
          discovered: candidates.length,
          verified,
          reused,
          rejected,
          error: undefined,
          durationMs: Math.round(performance.now() - began),
        }
      } catch (error) {
        return {
          source: source.key,
          status: 'unavailable' as const,
          discovered: 0,
          verified: [],
          reused,
          rejected,
          error:
            error instanceof CrawlError
              ? error.reason
              : error instanceof Error
                ? error.message
                : 'source could not be processed',
          durationMs: Math.round(performance.now() - began),
        }
      }
    }
    // A fixed number of slots, so one slow source does not hold up the ones scanned beside it.
    await Promise.all(
      Array.from({ length: parallelSources }, async () => {
        while (next < sources.length && !shutdown.signal.aborted) {
          const scan = await scanSource(sources[next++])
          // Saves run one at a time because they share one database connection.
          saved = saved.then(async () => {
            // An unreachable source keeps its listings; they expire on their own after 24 hours.
            if (scan.status === 'ok') await replaceSource(client, scan.source, scan.verified)
            const result = { ...scan, verified: scan.verified.length }
            summary.push(result)
            console.log(JSON.stringify(result))
          })
          await saved
        }
      }),
    )
    await pruneLlmCache()
    const history = await client.query<{ summary: SourceStatus[] }>(
      'SELECT summary FROM verification_runs ORDER BY id DESC LIMIT 2',
    )
    await client.query('INSERT INTO verification_runs (sources_ok, summary, started_at) VALUES ($1, $2::jsonb, $3)', [
      summary.filter((item) => item.status === 'ok').length,
      JSON.stringify(summary),
      startedAt,
    ])
    await announce(
      history.rows.map((row) => row.summary),
      summary,
      startedAt,
    )
    if (summary.length && summary.every((item) => item.status === 'unavailable'))
      throw new Error('No sources could be reached or processed.')
  } finally {
    try {
      await client.query('SELECT pg_advisory_unlock(483219764)')
    } finally {
      client.release()
    }
  }
}

try {
  if (watch && (!Number.isInteger(interval) || interval < 30 || interval > 720))
    throw new Error('CRAWL_INTERVAL_MINUTES must be an integer from 30 to 720.')
  do {
    try {
      await crawl()
    } catch (error) {
      console.error(error instanceof Error ? error.message : error)
      if (!watch) process.exitCode = 1
    }
    if (watch && !shutdown.signal.aborted) {
      await wait(interval * 60_000, undefined, { signal: shutdown.signal }).catch(() => undefined)
    }
  } while (watch && !shutdown.signal.aborted)
} finally {
  await closeDatabase()
}
