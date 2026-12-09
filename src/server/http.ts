import { lookup } from 'node:dns'
import type { LookupAddress } from 'node:dns'
import { BlockList, isIP } from 'node:net'
import type { LookupFunction } from 'node:net'
import robotsParser from 'robots-parser'
import { Agent, fetch as undiciFetch } from 'undici'

export type UrlRule = { host: string; path: RegExp; subdomains?: boolean }
export type Page = { url: URL; body: string }

const bot = 'PyxidaBot'
const headers = {
  'User-Agent': `${bot}/0.1 (public opportunity index)`,
  Accept: 'text/html,application/json,text/plain;q=0.8',
}
const maxBytes = 3_000_000
const cachedPages = 64
const redirects = [301, 302, 303, 307, 308]

const reserved = new BlockList()
for (const [network, prefix] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['224.0.0.0', 3],
] as const)
  reserved.addSubnet(network, prefix, 'ipv4')
for (const [network, prefix] of [
  ['::', 127],
  ['64:ff9b::', 96],
  ['fc00::', 7],
  ['fe80::', 10],
  ['ff00::', 8],
] as const)
  reserved.addSubnet(network, prefix, 'ipv6')

export function isPublicAddress(address: string) {
  const mapped = address.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i)?.[1]
  const family = isIP(mapped ?? address)
  if (!family) return false
  return !reserved.check(mapped ?? address, family === 4 ? 'ipv4' : 'ipv6')
}

const publicLookup: LookupFunction = (hostname, options, callback) => {
  lookup(hostname, { ...options, all: true }, (error, addresses: LookupAddress[]) => {
    if (error) return callback(error, '', 0)
    if (!addresses.length || !addresses.every(({ address }) => isPublicAddress(address)))
      return callback(Object.assign(new Error(`${hostname} is not a public address`), { code: 'EBLOCKED' }), '', 0)
    if (options.all) return (callback as unknown as (error: null, list: LookupAddress[]) => void)(null, addresses)
    callback(null, addresses[0].address, addresses[0].family)
  })
}

const dispatcher = new Agent({ connect: { lookup: publicLookup } })

export type Fetcher = (
  url: URL,
  init: { headers: Record<string, string>; redirect: 'manual'; signal: AbortSignal },
) => Promise<Response>

const publicFetch: Fetcher = (url, init) => undiciFetch(url, { ...init, dispatcher }) as unknown as Promise<Response>

function safeUrl(input: string, base?: URL) {
  const url = URL.parse(input, base)
  if (
    !url ||
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.port ||
    isIP(url.hostname.replace(/^\[(.*)\]$/, '$1')) ||
    /%2f|%5c|%2e/i.test(url.pathname)
  )
    return
  url.hash = ''
  return url
}

export function allowedUrl(input: string, rules: UrlRule[], base?: URL): URL | undefined {
  const url = safeUrl(input, base)
  if (
    url &&
    rules.some(
      ({ host, path, subdomains }) =>
        (url.hostname === host || (subdomains && url.hostname.endsWith(`.${host}`))) && path.test(url.pathname),
    )
  )
    return url
}

export class CrawlError extends Error {
  constructor(readonly reason: string) {
    super(reason)
  }
}

export function createCrawler(fetcher: Fetcher = publicFetch) {
  const robotCache = new Map<string, Promise<ReturnType<typeof robotsParser>>>()
  const pages = new Map<string, Promise<Page>>()
  const lanes = new Map<string, Promise<unknown>>()

  function request(url: URL, delay = 400) {
    const lane = lanes.get(url.hostname) ?? Promise.resolve()
    const next = lane.then(() =>
      fetcher(url, { headers, redirect: 'manual', signal: AbortSignal.timeout(12_000) }).catch((error: unknown) => {
        const cause = error instanceof Error ? (error.cause as { code?: string } | undefined) : undefined
        throw cause?.code === 'EBLOCKED' ? new CrawlError('destination is not a public address') : error
      }),
    )
    lanes.set(
      url.hostname,
      next.catch(() => undefined).then(() => new Promise((resolve) => setTimeout(resolve, delay))),
    )
    return next
  }

  async function body(response: Response) {
    if (!response.body) return ''
    if (Number(response.headers.get('content-length')) > maxBytes) {
      await response.body.cancel()
      throw new CrawlError('response exceeded the size limit')
    }
    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let size = 0
    let result = ''
    try {
      for (;;) {
        const chunk = await reader.read()
        if (chunk.done) return result + decoder.decode()
        size += chunk.value.byteLength
        if (size > maxBytes) throw new CrawlError('response exceeded the size limit')
        result += decoder.decode(chunk.value, { stream: true })
      }
    } finally {
      await reader.cancel().catch(() => undefined)
    }
  }

  function robots(url: URL) {
    const cached = robotCache.get(url.origin)
    if (cached) return cached
    const robotsUrl = new URL('/robots.txt', url)
    const result = (async () => {
      let target = safeUrl(robotsUrl.href)
      for (let hops = 0; target && hops <= 5; hops++) {
        const response = await request(target)
        if (redirects.includes(response.status)) {
          const location = response.headers.get('location')
          await response.body?.cancel()
          const next = location ? URL.parse(location, target) : null
          // A same-host downgrade to HTTP means the site serves no robots.txt over HTTPS; it is not followed.
          if (next?.protocol === 'http:' && next.hostname === target.hostname) return robotsParser(robotsUrl.href, '')
          target = location ? safeUrl(location, target) : undefined
          continue
        }
        if (response.ok) return robotsParser(robotsUrl.href, await body(response))
        await response.body?.cancel()
        // RFC 9309: a 4xx other than 429 means no crawl restrictions apply.
        if (response.status >= 400 && response.status < 500 && response.status !== 429)
          return robotsParser(robotsUrl.href, '')
        throw new CrawlError(`robots.txt HTTP ${response.status}`)
      }
      throw new CrawlError('robots.txt redirect could not be followed safely')
    })()
    robotCache.set(url.origin, result)
    return result
  }

  async function page(input: string, rules: UrlRule[]): Promise<Page> {
    let url = allowedUrl(input, rules)
    for (let hops = 0; url && hops <= 4; hops++) {
      const policy = await robots(url)
      if (policy.isAllowed(url.href, bot) === false) throw new CrawlError('blocked by robots.txt')
      const delay = (policy.getCrawlDelay(bot) ?? 0) * 1000
      if (delay > 30_000) throw new CrawlError('robots.txt crawl delay exceeded the worker limit')
      const response = await request(url, Math.max(400, delay))
      if (redirects.includes(response.status)) {
        const target = response.headers.get('location')
        await response.body?.cancel()
        url = target ? allowedUrl(target, rules, url) : undefined
        continue
      }
      if (!response.ok) {
        await response.body?.cancel()
        throw new CrawlError(`HTTP ${response.status}`)
      }
      return { url, body: await body(response) }
    }
    throw new CrawlError('URL or redirect was outside the approved sources')
  }

  return {
    get(input: string, rules: UrlRule[]) {
      const key = JSON.stringify([
        input,
        rules.map((rule) => [rule.host, rule.path.source, rule.path.flags, rule.subdomains]),
      ])
      const cached = pages.get(key)
      if (cached) return cached
      const pending = page(input, rules)
      pages.set(key, pending)
      // A crawl fetches thousands of pages; keeping every body until it ends exhausted the server's memory.
      if (pages.size > cachedPages) pages.delete(pages.keys().next().value!)
      return pending
    },
  }
}

export type Crawler = ReturnType<typeof createCrawler>
