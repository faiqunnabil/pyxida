import { load } from 'cheerio'
import { jobLabels } from '../opportunity'
import type { Field, Region } from '../opportunity'
import { classifyEmployment, classifyField } from './classification'
import { allowedUrl, CrawlError } from './http'
import type { Page, UrlRule } from './http'
import type { Source } from './jobs'
import { field, htmlContent, jsonRecord, links, matchesTitle, normalized, words } from './verify'
import type { Candidate } from './verify'

const anyPath = (url: string): UrlRule[] => [{ host: new URL(url).hostname, path: /^\/.*$/ }]
const region = (location: string): Region => (/\bindonesia\b/i.test(location) ? 'indonesia' : 'international')
const json = (page: Page): unknown => JSON.parse(page.body)
const pageTitle = (page: Page) => {
  const content = htmlContent(page)
  return `${content.heading} ${load(page.body)('title').text()}`
}

const kalibrrHost = 'www.kalibrr.com'
const kalibrrSearch = `https://${kalibrrHost}/kjs/job_board/search`
const kalibrrQueries = [
  'software engineer',
  'developer',
  'devops',
  'cloud engineer',
  'network engineer',
  'iot',
  'embedded',
  '2d artist',
  'mobile developer',
  'ui ux',
  'product manager',
  'intern',
]

const kalibrrSearchRules = [{ host: kalibrrHost, path: /^\/kjs\/job_board\/search$/ }]
const indonesianFirst = (a: Candidate, b: Candidate) => (a.region === b.region ? 0 : a.region === 'indonesia' ? -1 : 1)

function kalibrrRows(feed: Page) {
  const rows = jsonRecord(json(feed)).jobs
  if (!Array.isArray(rows)) throw new CrawlError('unexpected Kalibrr feed format')
  return rows.map(jsonRecord)
}

function kalibrrCandidate(feed: Page, record: Record<string, unknown>): Candidate[] {
  const id = String(record.id ?? '')
  const title = field(record, 'name')
  const slug = field(record, 'slug')
  const company = jsonRecord(record.company)
  const code = field(company, 'code')
  if (!/^\d+$/.test(id) || !/^[\w-]+$/.test(slug) || !/^[\w-]+$/.test(code)) return []
  if (record.visibility !== 'public' || record.apply_redirect_url) return []
  const category = classifyEmployment(title, field(record, 'tenure'))
  const jobField = classifyField(title)
  const place = jsonRecord(jsonRecord(record.google_location ?? {}).address_components ?? {})
  const location = [field(place, 'city'), field(place, 'country')].filter(Boolean).join(', ')
  const deadline = field(record, 'application_end_date')
  if (!category || !jobField || !location || !deadline) return []
  const listing = `https://${kalibrrHost}/c/${code}/jobs/${id}/${slug}`
  const listingRules = [{ host: kalibrrHost, path: new RegExp(`^/c/${code}/jobs/${id}/${slug}$`) }]
  const applicationRules = [{ host: kalibrrHost, path: new RegExp(`^/c/${code}/jobs/${id}/${slug}/apply$`) }]
  return [
    {
      key: `kalibrr:${id}`,
      title,
      organization: field(company, 'name') || field(record, 'company_name'),
      category,
      subtype: jobLabels[category],
      location,
      region: region(location),
      featured: false,
      field: jobField,
      workMode: record.is_work_from_home === true ? 'remote' : record.is_hybrid === true ? 'hybrid' : null,
      description: '',
      discoveryUrl: feed.url.href,
      listingUrl: listing,
      listingRules,
      applicationRules,
      inspect(page: Page) {
        const parsed = Date.parse(deadline)
        if (!Number.isFinite(parsed)) throw new CrawlError('invalid date in the job feed')
        return {
          title: pageTitle(page),
          text: htmlContent(page).text,
          application: `${listing}/apply`,
          deadline: new Date(parsed).toISOString(),
          status: 'published-by-recruiter' as const,
        }
      },
      applicationMatches: (destination: Page) => matchesTitle(title, pageTitle(destination)),
    } satisfies Candidate,
  ]
}

export const kalibrr: Source = {
  key: 'kalibrr',
  async discover(crawler) {
    const records = new Map<string, { feed: Page; record: Record<string, unknown> }>()
    for (const text of kalibrrQueries) {
      const feed = await crawler.get(
        `${kalibrrSearch}?${new URLSearchParams({ limit: '100', offset: '0', text })}`,
        kalibrrSearchRules,
      )
      for (const record of kalibrrRows(feed)) records.set(String(record.id), { feed, record })
    }
    return [...records.values()]
      .flatMap(({ feed, record }) => kalibrrCandidate(feed, record))
      .sort(indonesianFirst)
      .slice(0, 60)
  },
}

export function kalibrrCompany(code: string, limit: number): Source {
  return {
    key: `kalibrr-${code}`,
    async discover(crawler) {
      const feed = await crawler.get(
        `${kalibrrSearch}?${new URLSearchParams({ limit: '100', offset: '0', company: code })}`,
        kalibrrSearchRules,
      )
      // Kalibrr ignores the company filter in some queries, so each row's employer is checked again.
      return kalibrrRows(feed)
        .filter((record) => field(jsonRecord(record.company), 'code') === code)
        .flatMap((record) => kalibrrCandidate(feed, record))
        .slice(0, limit)
    },
  }
}

export function ctftimeSource(now = () => new Date()): Source {
  return {
    key: 'ctftime',
    async discover(crawler) {
      const start = Math.floor(+now() / 1000)
      const api = `https://ctftime.org/api/v1/events/?limit=40&start=${start}&finish=${start + 60 * 86_400}`
      const feed = await crawler.get(api, [{ host: 'ctftime.org', path: /^\/api\/v1\/events\/$/ }])
      const rows = json(feed)
      if (!Array.isArray(rows)) throw new CrawlError('unexpected CTFtime feed format')
      return rows
        .map(jsonRecord)
        .flatMap((record) => {
          const title = field(record, 'title')
          const location = field(record, 'location')
          const official = allowedUrl(field(record, 'url'), anyPath(field(record, 'url') || 'https://invalid.test'))
          const listing = allowedUrl(field(record, 'ctftime_url'), [{ host: 'ctftime.org', path: /^\/event\/\d+\/?$/ }])
          const begins = field(record, 'start')
          if (
            !official ||
            !listing ||
            official.hostname === 'ctftime.org' ||
            field(record, 'restrictions') !== 'Open' ||
            (record.onsite === true && !/\bindonesia\b/i.test(location)) ||
            !Number.isFinite(Date.parse(begins))
          )
            return []
          const name = normalized(title.replace(/\s*20\d{2}\s*$/, ''))
          return [
            {
              key: `ctftime:${listing.pathname}`,
              title,
              organization: Array.isArray(record.organizers)
                ? record.organizers.map((entry) => field(jsonRecord(entry), 'name')).join(', ') || title
                : title,
              category: 'competition' as const,
              subtype: 'Capture the Flag',
              location: record.onsite === true ? location : 'Online',
              region: region(location),
              featured: false,
              field: null,
              workMode: null,
              description: words(load(field(record, 'description')).text()).slice(0, 280),
              discoveryUrl: feed.url.href,
              listingUrl: listing.href,
              listingRules: [{ host: 'ctftime.org', path: /^\/event\/\d+\/?$/ }],
              applicationRules: anyPath(official.href),
              inspect(page: Page) {
                const officialLink = links(page).find((entry) => entry.href === official.href)
                if (!officialLink) throw new CrawlError('CTFtime event did not link the official site')
                return {
                  title: load(page.body)('h2').first().text(),
                  text: htmlContent(page).text,
                  application: official.href,
                  deadline: new Date(begins).toISOString(),
                  status: 'dated-call' as const,
                }
              },
              applicationMatches: (destination: Page) =>
                name.length >= 4 &&
                ` ${normalized(`${pageTitle(destination)} ${htmlContent(destination).text}`)} `.includes(` ${name} `),
            } satisfies Candidate,
          ]
        })
        .slice(0, 15)
    },
  }
}

const confsTopics: Array<[string, Field]> = [
  ['devops', 'cloud-infrastructure'],
  ['sre', 'cloud-infrastructure'],
  ['iot', 'iot'],
  ['networking', 'networking'],
  ['android', 'mobile'],
  ['ios', 'mobile'],
  ['ux', 'ui-ux'],
  ...['general', 'javascript', 'typescript', 'java', 'kotlin', 'golang', 'rust', 'python', 'php', 'ruby', 'dotnet'].map(
    (topic): [string, Field] => [topic, 'software'],
  ),
  ...['cpp', 'elixir', 'scala', 'graphql', 'css'].map((topic): [string, Field] => [topic, 'software']),
]

export function confsTechSource(now = () => new Date()): Source {
  return {
    key: 'confs-tech',
    async discover(crawler) {
      const year = now().getUTCFullYear()
      const seen = new Set<string>()
      const candidates: Candidate[] = []
      for (const edition of [year, year + 1]) {
        for (const [topic, topicField] of confsTopics) {
          const path = `/tech-conferences/conference-data/main/conferences/${edition}/${topic}.json`
          const feed = await crawler
            .get(`https://raw.githubusercontent.com${path}`, [
              { host: 'raw.githubusercontent.com', path: new RegExp(`^${path}$`) },
            ])
            .catch((error: unknown) => {
              if (error instanceof CrawlError && error.reason === 'HTTP 404') return undefined
              throw error
            })
          if (!feed) continue
          const rows = json(feed)
          if (!Array.isArray(rows)) throw new CrawlError('unexpected conference data format')
          for (const record of rows.map(jsonRecord)) {
            const home = allowedUrl(field(record, 'url'), anyPath(field(record, 'url') || 'https://invalid.test'))
            const cfp = allowedUrl(field(record, 'cfpUrl'), anyPath(field(record, 'cfpUrl') || 'https://invalid.test'))
            const closes = field(record, 'cfpEndDate')
            const name = field(record, 'name')
            if (!home || !cfp || !/^\d{4}-\d{2}-\d{2}$/.test(closes) || seen.has(home.href)) continue
            if (Date.parse(`${closes}T00:00:00Z`) <= +now()) continue
            seen.add(home.href)
            const location =
              record.online === true && !field(record, 'city')
                ? 'Online'
                : [field(record, 'city'), field(record, 'country')].filter(Boolean).join(', ')
            candidates.push({
              key: `confs-tech:${home.href}`,
              title: name,
              organization: name,
              category: 'conference',
              subtype: 'Call for papers',
              location,
              region: region(location),
              featured: false,
              field: topicField,
              workMode: null,
              description: `Call for papers for ${name}, held ${field(record, 'startDate')}${location ? ` in ${location}` : ''}.`,
              discoveryUrl: feed.url.href,
              listingUrl: home.href,
              listingRules: anyPath(home.href),
              applicationRules: anyPath(cfp.href),
              inspect(page: Page) {
                const content = htmlContent(page)
                return {
                  title: `${pageTitle(page)} ${content.text.slice(0, 2_000)}`,
                  text: content.text,
                  application: cfp.href,
                  deadline: `${closes}T00:00:00.000Z`,
                  status: 'dated-call' as const,
                }
              },
            })
          }
        }
      }
      return candidates.slice(0, 30)
    },
  }
}

export const feedSources = [kalibrr, ctftimeSource(), confsTechSource()]
