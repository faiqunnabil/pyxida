import { readFile } from 'node:fs/promises'
import { load } from 'cheerio'
import { z } from 'zod'
import { jobLabels } from '../opportunity'
import type { Region } from '../opportunity'
import { classifyEmployment, classifyField, classifyWorkMode } from './classification'
import { kalibrrCompany } from './feeds'
import { llmConfig } from './llm'
import { allowedUrl, CrawlError } from './http'
import type { Crawler, Page } from './http'
import { field, htmlContent, jsonRecord, links, matchesTitle, words } from './verify'
import type { Candidate } from './verify'
import registry from './boards.json' with { type: 'json' }

export type Source = { key: string; discover: (crawler: Crawler) => Promise<Candidate[]> }

const region = (location: string): Region => (/\bindonesia\b/i.test(location) ? 'indonesia' : 'international')
function job(
  key: string,
  title: string,
  organization: string,
  location: string,
  featured: boolean,
  employment = '',
  workplace = '',
  team = '',
) {
  const stated = classifyEmployment(title, employment)
  const field = classifyField(title, team)
  // An unlabelled job is kept only when the AI review can confirm its employment type from the listing text.
  const category = stated ?? (llmConfig() ? 'full-time' : null)
  if (!category || !field || !location) return null
  return {
    needsEmployment: !stated,
    key,
    title,
    organization,
    location,
    region: region(location),
    featured,
    category,
    field,
    workMode: classifyWorkMode(workplace, location, title),
    subtype: jobLabels[category],
    description: '',
  }
}

// Labelled jobs need no AI quota, so they fill each source's cap before unlabelled ones.
const preferred = (a: Candidate, b: Candidate) =>
  Number(a.needsEmployment ?? false) - Number(b.needsEmployment ?? false) ||
  Number(b.region === 'indonesia') - Number(a.region === 'indonesia')

function dataRows(page: Page, key: string) {
  const rows = jsonRecord(JSON.parse(page.body))[key]
  if (!Array.isArray(rows)) throw new CrawlError('unexpected job feed format')
  return rows.map(jsonRecord)
}

function isoDate(value: string) {
  if (!value) return null
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return `${value}T00:00:00Z`
  if (!Number.isFinite(Date.parse(value))) throw new CrawlError('invalid date in the job feed')
  return new Date(value).toISOString()
}

function metadata(record: Record<string, unknown>, name: RegExp) {
  if (!Array.isArray(record.metadata)) return ''
  const type = record.metadata.map(jsonRecord).find((entry) => name.test(field(entry, 'name')))
  return type ? field(type, 'value') : ''
}

function greenhouse(board: string, company: string, featured: boolean, limit = 42): Source {
  const key = `greenhouse-${board.toLowerCase()}`
  const api = `https://boards-api.greenhouse.io/v1/boards/${board}/jobs`
  const apiRules = [{ host: 'boards-api.greenhouse.io', path: new RegExp(`^/v1/boards/${board}/jobs(?:/\\d+)?$`) }]
  const publicRules = [
    ...['job-boards.greenhouse.io', 'boards.greenhouse.io'].map((host) => ({
      host,
      path: new RegExp(`^/${board}/jobs/\\d+/?$`, 'i'),
    })),
    ...(board === 'janestreet'
      ? [{ host: 'www.janestreet.com', path: /^\/join-jane-street\/(apply|position)\/\d+\/?$/ }]
      : []),
    ...(board === 'cloudflare' ? [{ host: 'www.cloudflare.com', path: /^\/careers\/jobs\/[^/]+\/?$/ }] : []),
  ]
  return {
    key,
    async discover(crawler) {
      const feed = await crawler.get(api, apiRules)
      return dataRows(feed, 'jobs')
        .flatMap((record) => {
          const title = field(record, 'title')
          const id = String(record.id ?? '')
          if (!/^\d+$/.test(id)) return []
          const app = allowedUrl(field(record, 'absolute_url'), publicRules)
          if (!app || !new RegExp(`(?:/|=)${id}(?:/|[?&]|$)`).test(app.href)) return []
          const location = record.location ? field(jsonRecord(record.location), 'name') : ''
          const position = job(
            `${key}:${id}`,
            title,
            company,
            location,
            featured,
            metadata(record, /^(?:employment|job) type$/i),
            metadata(record, /^(?:workplace type|work mode|work arrangement)$/i),
            metadata(record, /^(?:team|specialization)$/i),
          )
          if (!position) return []
          return [
            {
              ...position,
              discoveryUrl: api,
              listingUrl: `${api}/${id}?questions=true`,
              listingRules: apiRules,
              applicationRules: publicRules,
              async inspect(page: Page) {
                const detail = jsonRecord(JSON.parse(page.body))
                if (String(detail.id) !== id || detail.active === false || detail.published === false)
                  throw new CrawlError('job ID or recruitment status did not match')
                if (
                  field(detail, 'company_name') &&
                  !matchesTitle(company, field(detail, 'company_name')) &&
                  field(detail, 'company_name').toLowerCase() !== company.toLowerCase()
                )
                  throw new CrawlError('employer name did not match')
                const detailUrl = allowedUrl(field(detail, 'absolute_url'), publicRules)
                if (!detailUrl || detailUrl.href !== app.href) throw new CrawlError('application URLs did not match')
                const decoded = load(field(detail, 'content')).text()
                const text = words(load(decoded).text())
                return {
                  title: field(detail, 'title'),
                  text,
                  application: app.href,
                  status: 'published-by-recruiter' as const,
                  deadline: isoDate(field(detail, 'application_deadline') || field(record, 'application_deadline')),
                }
              },
            } satisfies Candidate,
          ]
        })
        .sort(preferred)
        .slice(0, limit)
    },
  }
}

function ashby(board: string, organization: string, featured: boolean, limit = 36): Source {
  const key = `ashby-${board}`
  const api = `https://api.ashbyhq.com/posting-api/job-board/${board}`
  const apiRules = [{ host: 'api.ashbyhq.com', path: new RegExp(`^/posting-api/job-board/${board}/?$`) }]
  const jobRules = [{ host: 'jobs.ashbyhq.com', path: new RegExp(`^/${board}/[a-f0-9-]{36}/?$`) }]
  const applicationRules = [{ host: 'jobs.ashbyhq.com', path: new RegExp(`^/${board}/[a-f0-9-]{36}/application/?$`) }]
  return {
    key,
    async discover(crawler) {
      const feed = await crawler.get(api, apiRules)
      return dataRows(feed, 'jobs')
        .flatMap((record) => {
          const listing = allowedUrl(field(record, 'jobUrl'), jobRules)
          const application = allowedUrl(field(record, 'applyUrl'), applicationRules)
          if (
            record.isListed === false ||
            !listing ||
            !application ||
            application.pathname.replace(/\/$/, '') !== `${listing.pathname.replace(/\/$/, '')}/application`
          )
            return []
          const position = job(
            `${key}:${listing.pathname}`,
            field(record, 'title'),
            organization,
            field(record, 'location'),
            featured,
            field(record, 'employmentType'),
            field(record, 'workplaceType'),
            field(record, 'team'),
          )
          if (!position || !position.title) return []
          return [
            {
              ...position,
              discoveryUrl: feed.url.href,
              listingUrl: listing.href,
              listingRules: jobRules,
              applicationRules,
              inspect(page: Page) {
                const content = htmlContent(page)
                const $ = load(page.body)
                const title = words($('meta[property="og:title"]').attr('content') ?? content.heading)
                const details = field(record, 'descriptionPlain')
                return {
                  title,
                  text: `${content.text} ${details}`,
                  application: application.href,
                  status: 'published-by-recruiter' as const,
                  deadline: isoDate(field(record, 'applicationDeadline')),
                }
              },
              applicationMatches(page: Page) {
                const $ = load(page.body)
                return (
                  page.url.pathname.replace(/\/$/, '') === application.pathname.replace(/\/$/, '') &&
                  matchesTitle(
                    position.title,
                    `${htmlContent(page).text} ${$('title').text()} ${$('meta[property="og:title"]').attr('content') ?? ''}`,
                  )
                )
              },
            } satisfies Candidate,
          ]
        })
        .sort(preferred)
        .slice(0, limit)
    },
  }
}

function lever(board: string, organization: string, featured: boolean, location?: string, limit = 24): Source {
  const key = `lever-${board}`
  const query = new URLSearchParams({ mode: 'json', ...(location ? { location } : {}) })
  const api = `https://api.lever.co/v0/postings/${board}?${query}`
  const apiRules = [{ host: 'api.lever.co', path: new RegExp(`^/v0/postings/${board}/?$`) }]
  const jobRules = [{ host: 'jobs.lever.co', path: new RegExp(`^/${board}/[a-f0-9-]{36}/?$`) }]
  const applicationRules = [{ host: 'jobs.lever.co', path: new RegExp(`^/${board}/[a-f0-9-]{36}/apply/?$`) }]
  return {
    key,
    async discover(crawler) {
      const feed = await crawler.get(api, apiRules)
      const rows: unknown = JSON.parse(feed.body)
      if (!Array.isArray(rows)) throw new CrawlError('unexpected Lever feed format')
      return rows
        .map(jsonRecord)
        .flatMap((record) => {
          const id = field(record, 'id')
          const listing = allowedUrl(field(record, 'hostedUrl'), jobRules)
          const application = allowedUrl(field(record, 'applyUrl'), applicationRules)
          if (
            !listing ||
            !application ||
            listing.pathname.replace(/\/$/, '') !== `/${board}/${id}` ||
            application.pathname.replace(/\/$/, '') !== `/${board}/${id}/apply`
          )
            return []
          const metadata = jsonRecord(record.categories)
          const locations = [
            field(metadata, 'location'),
            ...(Array.isArray(metadata.allLocations) ? metadata.allLocations : []),
          ]
          const locationLabel = [
            ...new Set(
              locations.filter((value): value is string => typeof value === 'string' && Boolean(value.trim())),
            ),
          ].join(' / ')
          const position = job(
            `${key}:${id}`,
            field(record, 'text'),
            organization,
            locationLabel,
            featured,
            field(metadata, 'commitment'),
            field(record, 'workplaceType'),
            field(metadata, 'team'),
          )
          if (!position) return []
          return [
            {
              ...position,
              discoveryUrl: feed.url.href,
              listingUrl: listing.href,
              listingRules: jobRules,
              applicationRules,
              inspect(page: Page) {
                const content = htmlContent(page)
                if (!links(page).some((entry) => entry.href === application.href && /apply/i.test(entry.text))) {
                  throw new CrawlError('Lever application link does not match the listing')
                }
                return {
                  title: content.heading,
                  text: content.text,
                  application: application.href,
                  status: 'published-by-recruiter' as const,
                  deadline: null,
                }
              },
            } satisfies Candidate,
          ]
        })
        .sort(preferred)
        .slice(0, limit)
    },
  }
}

const curatedSources = [
  greenhouse('janestreet', 'Jane Street', true),
  greenhouse('Xendit', 'Xendit', true),
  greenhouse('cloudflare', 'Cloudflare', true),
  greenhouse('stripe', 'Stripe', true),
  greenhouse('gitlab', 'GitLab', true),
  greenhouse('datadog', 'Datadog', true),
  greenhouse('mongodb', 'MongoDB', false),
  greenhouse('elastic', 'Elastic', false),
  greenhouse('okta', 'Okta', false),
  greenhouse('coinbase', 'Coinbase', false),
  greenhouse('twilio', 'Twilio', false),
  greenhouse('reddit', 'Reddit', false),
  greenhouse('pinterest', 'Pinterest', false),
  greenhouse('airbnb', 'Airbnb', false),
  greenhouse('dropbox', 'Dropbox', false),
  greenhouse('fastly', 'Fastly', false),
  greenhouse('figma', 'Figma', false),
  greenhouse('grafanalabs', 'Grafana Labs', false),
  greenhouse('canonical', 'Canonical', false),
  greenhouse('discord', 'Discord', false),
  ashby('vercel', 'Vercel', true),
  ashby('linear', 'Linear', false),
  ashby('supabase', 'Supabase', false),
  ashby('projectsbyif', 'Projects by IF', false),
  ashby('posthog', 'PostHog', false),
  ashby('sentry', 'Sentry', false),
  ashby('replit', 'Replit', false),
  ashby('railway', 'Railway', false),
  lever('zencore', 'Zencore', false),
  lever('coderio', 'Coderio', false),
  lever('coins', 'Coins.ph', false, 'Indonesia'),
  lever('ninjavan', 'Ninja Van', true),
  lever('spotify', 'Spotify', false),
]

const registryBoard = z.object({
  ats: z.enum(['greenhouse', 'lever', 'ashby', 'kalibrr']),
  board: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/),
  company: z.string().trim().min(1).max(80),
  indonesia: z.boolean(),
})
export type RegistryBoard = z.infer<typeof registryBoard>

const adapters = { greenhouse, lever, ashby }
// Registry boards get a small cap so a crawl of a thousand employers stays polite to each ATS.
export const registryCap = 5

export function registrySources(boards: unknown[], skip: Set<string>): Source[] {
  // Sorting by board name mixes the ATS hosts, so consecutive sources wait on different per-host queues.
  const valid = boards
    .flatMap((entry) => {
      const parsed = registryBoard.safeParse(entry)
      return parsed.success ? [parsed.data] : []
    })
    .sort((a, b) => Number(b.indonesia) - Number(a.indonesia) || a.board.localeCompare(b.board))
  const sources = new Map<string, Source>()
  for (const { ats, board, company } of valid) {
    const source =
      ats === 'kalibrr'
        ? kalibrrCompany(board, registryCap)
        : ats === 'lever'
          ? lever(board, company, false, undefined, registryCap)
          : adapters[ats](board, company, false, registryCap)
    const key = source.key.toLowerCase()
    if (skip.has(key) || sources.has(key)) continue
    sources.set(key, source)
  }
  return [...sources.values()]
}

/** The registry the spider service last wrote to BOARD_REGISTRY_PATH, or the bundled one until it has. */
export async function loadRegistry(path = process.env.BOARD_REGISTRY_PATH): Promise<unknown[]> {
  if (!path) return registry
  try {
    const rows: unknown = JSON.parse(await readFile(path, 'utf8'))
    if (Array.isArray(rows) && rows.length) return rows
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT')
      console.error('Board registry unreadable, using the bundled one:', error instanceof Error ? error.message : error)
  }
  return registry
}

const curatedKeys = new Set(curatedSources.map((source) => source.key.toLowerCase()))
export const jobSources = (boards: unknown[] = registry) => [...curatedSources, ...registrySources(boards, curatedKeys)]
