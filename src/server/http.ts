import robotsParser from 'robots-parser'

export type UrlRule = { host: string; path: RegExp }
export type Page = { url: URL; body: string }

const bot = 'PyxidaBot'
const headers = {
  'User-Agent': `${bot}/0.1 (public opportunity index)`,
  Accept: 'text/html,application/json,text/plain;q=0.8',
}
const maxBytes = 3_000_000

export function allowedUrl(input: string, rules: UrlRule[], base?: URL): URL | undefined {
  try {
    const url = new URL(input, base)
    if (url.protocol !== 'https:' || url.username || url.password || url.port || /%2f|%5c|%2e/i.test(url.pathname))
      return
    if (rules.some(({ host, path }) => url.hostname === host && path.test(url.pathname))) {
      url.hash = ''
      return url
    }
  } catch {
    return
  }
}

export class CrawlError extends Error {
  constructor(readonly reason: string) {
    super(reason)
  }
}

export function createCrawler() {
  const robotCache = new Map<string, Promise<ReturnType<typeof robotsParser>>>()
  const pages = new Map<string, Promise<Page>>()
  const lanes = new Map<string, Promise<unknown>>()

  function request(url: URL, delay = 400, redirect: RequestRedirect = 'manual') {
    const lane = lanes.get(url.hostname) ?? Promise.resolve()
    const next = lane.then(() => fetch(url, { headers, redirect, signal: AbortSignal.timeout(12_000) }))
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
    const result = request(robotsUrl, 400, 'follow').then(async (response) => {
      if (response.ok) return robotsParser(robotsUrl.href, await body(response))
      await response.body?.cancel()
      // RFC 9309: a 4xx other than 429 means no crawl restrictions apply.
      if (response.status >= 400 && response.status < 500 && response.status !== 429)
        return robotsParser(robotsUrl.href, '')
      throw new CrawlError(`robots.txt HTTP ${response.status}`)
    })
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
      if ([301, 302, 303, 307, 308].includes(response.status)) {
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
      const key = JSON.stringify([input, rules.map((rule) => [rule.host, rule.path.source, rule.path.flags])])
      const cached = pages.get(key)
      if (cached) return cached
      const pending = page(input, rules)
      pages.set(key, pending)
      return pending
    },
  }
}

export type Crawler = ReturnType<typeof createCrawler>
