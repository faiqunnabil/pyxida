import { load } from 'cheerio'
import { jobLabels } from '../opportunity'
import type { Region } from '../opportunity'
import { classifyEmployment, classifyField, classifyWorkMode } from './classification'
import { llmConfig } from './llm'
import { allowedUrl, CrawlError } from './http'
import type { Crawler, Page } from './http'
import { field, htmlContent, isInternship, jsonRecord, links, matchesTitle, words } from './verify'
import type { Candidate } from './verify'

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

function greenhouse(board: string, company: string, featured: boolean): Source {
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
        .sort((a, b) => Number(b.region === 'indonesia') - Number(a.region === 'indonesia'))
        .slice(0, 42)
    },
  }
}

const amazonHost = 'www.amazon.jobs'
const amazonFeed = `https://${amazonHost}/en/search.json?base_query=internship&result_limit=20&sort=recent`
const amazonDetail = [{ host: amazonHost, path: /^\/en\/jobs\/\d+\/[\w-]+\/?$/ }]
const amazonApply = [
  { host: amazonHost, path: /^\/(?:(?:en\/)?apply\/\d+|applicant\/jobs\/\d+\/apply)\/?$/ },
  { host: 'amazon.jobs', path: /^\/(?:en\/)?apply\/\d+\/?$/ },
  { host: 'account.amazon.jobs', path: /^\/(?:en-US\/)?(?:apply(?:\/.*)?|jobs\/\d+\/apply|sign-in|signin|login)\/?$/ },
  { host: 'auth.amazon.jobs', path: /^\/(?:auth\/)?(?:login|signin|authorize|oauth2\/authorize)\/?$/ },
  { host: 'passport.amazon.jobs', path: /^\/(?:auth\/)?(?:login|signin|authorize|oauth2\/authorize)\/?$/ },
]

const amazon: Source = {
  key: 'amazon',
  async discover(crawler) {
    const feed = await crawler.get(amazonFeed, [{ host: amazonHost, path: /^\/en\/search\.json$/ }])
    return dataRows(feed, 'jobs').flatMap((record) => {
      const title = field(record, 'title')
      const id = String(record.id_icims ?? '')
      const listing = allowedUrl(field(record, 'job_path'), amazonDetail, feed.url)
      const country = field(record, 'country_code')
      const displayLocation = field(record, 'normalized_location') || field(record, 'location')
      const position = job(`amazon:${id}`, title, 'Amazon', displayLocation, true, field(record, 'job_schedule_type'))
      if (
        !isInternship(title) ||
        !listing ||
        !/^\d+$/.test(id) ||
        listing.pathname.split('/')[3] !== id ||
        !country ||
        !position
      )
        return []
      return [
        {
          ...position,
          region: country === 'IDN' ? 'indonesia' : 'international',
          discoveryUrl: feed.url.href,
          listingUrl: listing.href,
          listingRules: amazonDetail,
          applicationRules: amazonApply,
          inspect(page: Page) {
            const content = htmlContent(page)
            const apply = links(page).find(
              (entry) => /apply/i.test(entry.text) && allowedUrl(entry.href, amazonApply) && entry.href.includes(id),
            )
            if (!apply) throw new CrawlError('Amazon application link was missing')
            return {
              title: content.heading,
              text: content.text,
              application: apply.href,
              status: 'published-by-recruiter' as const,
              deadline: null,
            }
          },
          applicationMatches(destination: Page) {
            const content = htmlContent(destination)
            return (
              matchesTitle(title, content.text) ||
              (/amazon\.jobs$/.test(destination.url.hostname) &&
                /(?:sign in|log in|create an account)/i.test(content.text))
            )
          },
        } satisfies Candidate,
      ]
    })
  },
}

function ashby(board: string, organization: string, featured: boolean): Source {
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
        .slice(0, 36)
    },
  }
}

function smartRecruiters(board: string, organization: string, featured: boolean, maxPages: number): Source {
  const key = `smartrecruiters-${board.toLowerCase()}`
  const api = `https://api.smartrecruiters.com/v1/companies/${board}/postings`
  const apiRules = [
    { host: 'api.smartrecruiters.com', path: new RegExp(`^/v1/companies/${board}/postings(?:/\\d+)?/?$`, 'i') },
  ]
  const publicRules = [{ host: 'jobs.smartrecruiters.com', path: new RegExp(`^/${board}/\\d+[\\w-]*/?$`, 'i') }]
  return {
    key,
    async discover(crawler) {
      const pageSize = 100
      const visited: Array<{ feed: Page; record: Record<string, unknown> }> = []
      for (let offset = 0; offset < maxPages * pageSize; offset += pageSize) {
        const feed = await crawler.get(`${api}?limit=${pageSize}&offset=${offset}`, apiRules)
        const listings = dataRows(feed, 'content')
        visited.push(...listings.map((record) => ({ feed, record })))
        if (listings.length < pageSize) break
      }
      return visited
        .flatMap(({ feed, record }) => {
          const title = field(record, 'name')
          const id = field(record, 'id')
          const detail = allowedUrl(field(record, 'ref'), apiRules)
          if (record.visibility !== 'PUBLIC' || !/^\d+$/.test(id) || !detail || !detail.pathname.endsWith(`/${id}`))
            return []
          const place = jsonRecord(record.location)
          const employment = record.typeOfEmployment ? jsonRecord(record.typeOfEmployment) : {}
          const country = field(place, 'country').toUpperCase()
          if (!/^[A-Z]{2}$/.test(country)) return []
          const countryName = new Intl.DisplayNames(['en'], { type: 'region' }).of(country)
          const location = [field(place, 'city'), countryName].filter(Boolean).join(', ')
          const workplace =
            place.hybrid === true
              ? 'Hybrid'
              : place.remote === true
                ? 'Remote'
                : place.remote === false && place.hybrid === false
                  ? 'OnSite'
                  : ''
          const custom = Array.isArray(record.customField) ? record.customField.map(jsonRecord) : []
          const team = custom
            .filter((item) => /^(job family|department name)$/i.test(field(item, 'fieldLabel')))
            .map((item) => field(item, 'valueLabel'))
            .join(' ')
          const position = job(
            `${key}:${id}`,
            title,
            organization,
            location,
            featured,
            field(employment, 'label'),
            workplace,
            team,
          )
          if (!position) return []
          return [
            {
              ...position,
              region: country === 'ID' ? ('indonesia' as const) : ('international' as const),
              discoveryUrl: feed.url.href,
              listingUrl: detail.href,
              listingRules: apiRules,
              applicationRules: publicRules,
              inspect(page: Page) {
                const fresh = jsonRecord(JSON.parse(page.body))
                const portal = allowedUrl(field(fresh, 'postingUrl'), publicRules)
                const apply = allowedUrl(field(fresh, 'applyUrl'), publicRules)
                if (
                  fresh.active !== true ||
                  field(fresh, 'id') !== id ||
                  field(fresh, 'uuid') !== field(record, 'uuid') ||
                  field(jsonRecord(fresh.company), 'identifier').toLowerCase() !== board.toLowerCase() ||
                  !portal?.pathname.startsWith(`/${board}/${id}`) ||
                  !apply ||
                  apply.pathname !== portal.pathname
                )
                  throw new CrawlError('posting identity or activity is not confirmed')
                const sections = jsonRecord(jsonRecord(fresh.jobAd).sections)
                const text = Object.values(sections)
                  .map((section) => words(load(field(jsonRecord(section), 'text')).text()))
                  .join(' ')
                return {
                  title: field(fresh, 'name'),
                  text,
                  application: portal.href,
                  status: 'published-by-recruiter' as const,
                  deadline: null,
                }
              },
              applicationMatches(page: Page) {
                const content = htmlContent(page)
                return (
                  matchesTitle(title, content.text) &&
                  /\b(?:apply now|i.?m interested|apply for this job|lamar)\b/i.test(content.text)
                )
              },
            } satisfies Candidate,
          ]
        })
        .sort((a, b) => Number(b.region === 'indonesia') - Number(a.region === 'indonesia'))
        .slice(0, 42)
    },
  }
}

function lever(board: string, organization: string, featured: boolean, location?: string): Source {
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
        .slice(0, 24)
    },
  }
}

export const jobSources = [
  smartRecruiters('Grab', 'Grab', true, 5),
  smartRecruiters('Ubisoft2', 'Ubisoft', true, 3),
  amazon,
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
