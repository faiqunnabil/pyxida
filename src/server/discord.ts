import { setTimeout as wait } from 'node:timers/promises'
import { fieldInfo } from '../opportunity'
import type { Opportunity } from '../opportunity'

type Embed = { title: string; url: string; description: string; footer: { text: string } }
export type DiscordMessage = { content?: string; embeds?: Embed[]; allowed_mentions: { parse: [] } }
export type SourceStatus = { source: string; status: 'ok' | 'unavailable'; error?: string }

const webhook = /^https:\/\/(?:canary\.|ptb\.)?discord(?:app)?\.com\/api\/webhooks\/\d+\/[\w-]+$/
const noMentions = { parse: [] as [] }
const maxListings = 30
const maxSources = 20

const clip = (text: string, length: number) => (text.length > length ? `${text.slice(0, length - 1)}…` : text)

/** Webhooks and the public site address from the environment. A value that is not a Discord webhook is reported, never used. */
export function discordConfig(env: Record<string, string | undefined> = process.env) {
  const invalid: string[] = []
  const read = (name: string) => {
    const value = env[name]?.trim()
    if (!value) return undefined
    if (webhook.test(value)) return value
    invalid.push(name)
    return undefined
  }
  const listings = read('DISCORD_WEBHOOK_URL')
  const alerts = read('DISCORD_ALERT_WEBHOOK_URL') ?? listings
  const origin = env.PUBLIC_URL?.trim().replace(/\/+$/, '')
  return {
    listings,
    alerts,
    origin: origin && /^https?:\/\/[^/?#]+(?:\/[^?#]*)?$/.test(origin) ? origin : undefined,
    invalid,
  }
}

/** Posts for listings first seen in this crawl: ten embeds a message, then a count of the rest. */
export function newListingMessages(items: Opportunity[], origin?: string): DiscordMessage[] {
  const embeds = items.slice(0, maxListings).map((item) => ({
    title: clip(item.title, 256),
    url: origin ? `${origin}/opportunity/${item.id}` : item.listingUrl,
    description: clip(
      [
        `${item.organization} · ${item.location}`,
        item.deadline && `Deadline <t:${Math.floor(Date.parse(item.deadline) / 1000)}:D>`,
        item.description,
      ]
        .filter(Boolean)
        .join('\n'),
      500,
    ),
    footer: { text: [item.subtype, item.field && fieldInfo[item.field]].filter(Boolean).join(' · ') },
  }))
  const messages: DiscordMessage[] = []
  for (let start = 0; start < embeds.length; start += 10)
    messages.push({ embeds: embeds.slice(start, start + 10), allowed_mentions: noMentions })
  if (messages.length) messages[0].content = `**${items.length} new ${items.length === 1 ? 'listing' : 'listings'}**`
  const rest = items.length - embeds.length
  if (rest > 0)
    messages.push({
      content: `…and ${rest} more${origin ? ` at ${origin}` : '.'}`,
      allowed_mentions: noMentions,
    })
  return messages
}

/** Sources that failed in the last two crawls after working before, and sources that work again after such a failure. */
export function sourceChanges(earlier: SourceStatus[], previous: SourceStatus[], current: SourceStatus[]) {
  const status = (runs: SourceStatus[]) => new Map(runs.map((run) => [run.source, run.status]))
  const [before, last] = [status(earlier), status(previous)]
  return {
    broken: current.filter(
      (run) =>
        run.status === 'unavailable' && last.get(run.source) === 'unavailable' && before.get(run.source) === 'ok',
    ),
    recovered: current.filter(
      (run) =>
        run.status === 'ok' && last.get(run.source) === 'unavailable' && before.get(run.source) === 'unavailable',
    ),
  }
}

export function sourceAlert({ broken, recovered }: ReturnType<typeof sourceChanges>): DiscordMessage | null {
  if (!broken.length && !recovered.length) return null
  const list = (runs: SourceStatus[], line: (run: SourceStatus) => string) =>
    [
      ...runs.slice(0, maxSources).map(line),
      ...(runs.length > maxSources ? [`- and ${runs.length - maxSources} more`] : []),
    ].join('\n')
  const parts = [
    broken.length &&
      `**${broken.length} ${broken.length === 1 ? 'source' : 'sources'} failed two crawls in a row**\n${list(broken, (run) => `- ${run.source}: ${run.error ?? 'unavailable'}`)}`,
    recovered.length && `**Working again**\n${list(recovered, (run) => `- ${run.source}`)}`,
  ].filter(Boolean)
  return { content: clip(parts.join('\n\n'), 2000), allowed_mentions: noMentions }
}

/** Sends one message, waiting once when Discord asks the client to slow down. Errors never include the webhook URL. */
export async function postDiscord(url: string, message: DiscordMessage, fetcher: typeof fetch = fetch) {
  for (let attempt = 0; ; attempt += 1) {
    const response = await fetcher(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(message),
      signal: AbortSignal.timeout(10_000),
    })
    if (response.ok) return
    if (response.status === 429 && attempt === 0) {
      const body = (await response.json().catch(() => ({}))) as { retry_after?: number }
      await wait(Math.min(Number(body.retry_after) || 1, 10) * 1000)
      continue
    }
    throw new Error(`Discord webhook answered ${response.status}`)
  }
}
