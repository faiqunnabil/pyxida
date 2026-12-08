import { load } from 'cheerio'
import type { Category, Field } from '../opportunity'
import { allowedUrl, CrawlError } from './http'
import type { Page, UrlRule } from './http'
import type { Source } from './jobs'
import { htmlContent, links, matchesTitle, words } from './verify'
import type { Candidate } from './verify'

const months = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]
const englishDate = String.raw`\d{1,2}(?:st|nd|rd|th)? (?:${months.join('|')}) 20\d{2}`
const englishMonthFirst = String.raw`[a-z]{3,9}\.? \d{1,2},? 20\d{2}`
const indonesianMonths = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
]
const indonesianDate = String.raw`\d{1,2} (?:${indonesianMonths.join('|')}) 20\d{2}`
const datePattern = `(\\d{1,2}) (${months.join('|')}|Decmeber) (20\\d{2})`

export function datesIn(text: string) {
  const pattern = new RegExp(
    String.raw`${englishDate}|${indonesianDate}|${englishMonthFirst}|\b\d{2}/\d{2}/20\d{2}\b`,
    'gi',
  )
  return text.match(pattern) ?? []
}

export function deadlineFrom(text: string, offset: string, time = '23:59:59') {
  const numeric = text.match(/^(\d{2})\/(\d{2})\/(20\d{2})$/)
  const monthFirst = text.match(/^([a-z]+)\.?\s+(\d{1,2}),?\s+(20\d{2})$/i)
  const matchingMonth =
    monthFirst &&
    months.find(
      (name) =>
        name.toLowerCase() === monthFirst[1].toLowerCase() ||
        name.slice(0, 3).toLowerCase() === monthFirst[1].toLowerCase(),
    )
  const date = numeric
    ? `${numeric[1]} ${months[Number(numeric[2]) - 1]} ${numeric[3]}`
    : monthFirst && matchingMonth
      ? `${monthFirst[2]} ${matchingMonth} ${monthFirst[3]}`
      : text.replace(/(\d)(?:st|nd|rd|th)\b/i, '$1')
  const indonesian = date.match(new RegExp(String.raw`^(\d{1,2}) (${indonesianMonths.join('|')}) (20\d{2})$`, 'i'))
  const translated =
    indonesian && months[indonesianMonths.findIndex((name) => name.toLowerCase() === indonesian[2].toLowerCase())]
  const match = (indonesian ? `${indonesian[1]} ${translated} ${indonesian[3]}` : date).match(
    new RegExp(`^${datePattern}$`, 'i'),
  )
  if (!match) throw new CrawlError('unsupported date format')
  const monthName = match[2].toLowerCase().replace('decmeber', 'december')
  const month = months.findIndex((value) => value.toLowerCase() === monthName)
  const day = Number(match[1])
  if (new Date(Date.UTC(Number(match[3]), month, day)).getUTCDate() !== day)
    throw new CrawlError('invalid calendar date')
  return new Date(
    `${match[3]}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}T${time}${offset}`,
  ).toISOString()
}

function registrationOpens(opening: string, closing: string, deadline: string, offset: string, time = '00:00:00') {
  if (/20\d{2}$/.test(opening)) return deadlineFrom(opening, offset, time)
  if (/^\d{1,2}$/.test(opening)) return deadlineFrom(opening + closing.slice(closing.indexOf(' ')), offset, time)
  const year = Number(closing.slice(-4))
  const sameYear = deadlineFrom(`${opening} ${year}`, offset, time)
  return sameYear < deadline ? sameYear : deadlineFrom(`${opening} ${year - 1}`, offset, time)
}

function exact(url: string): UrlRule[] {
  const parsed = new URL(url)
  return [
    {
      host: parsed.hostname,
      path: new RegExp(`^${parsed.pathname.replace(/\/$/, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/?$`),
    },
  ]
}

const googleForms = { host: 'docs.google.com', path: /^\/forms\/d\/(?:e\/)?[\w-]+\/viewform\/?$/ }
const microsoftForms = { host: 'forms.cloud.microsoft', path: /^\/pages\/responsepage\.aspx$/i }
const formsOffice = { host: 'forms.office.com', path: /^\/(?:r\/[\w-]+|Pages\/ResponsePage\.aspx)$/i }
export const formLinks = [googleForms, microsoftForms, formsOffice, { host: 'forms.gle', path: /^\/[a-z\d]+\/?$/i }]

type Program = {
  key: string
  title: string
  identity: string
  organizer: string
  category: Category
  field?: Field
  subtype: string
  location: string
  featured: boolean
  description: string
  index: string
  listing: string | { rule: UrlRule; label: RegExp; existing?: string }
  corroborate: RegExp
  eligibility?: RegExp
  deadline: {
    from: 'index' | 'listing'
    pattern: RegExp
    offset: string
    time?: string
    confirmInIndex?: boolean
    opensPattern?: RegExp
    opensTime?: string
  }
  apply: { label: RegExp; rules: UrlRule[]; match: (page: Page, listing: Page) => boolean }
}

function program(config: Program): Source {
  return {
    key: config.key,
    async discover(crawler) {
      const index = await crawler.get(config.index, exact(config.index))
      const indexContent = htmlContent(index).text
      if (!config.corroborate.test(indexContent)) return []
      const directoryRules = typeof config.listing === 'string' ? exact(config.listing) : [config.listing.rule]
      const listings = new Map<string, URL>()
      for (const link of links(index)) {
        if (typeof config.listing !== 'string' && !config.listing.label.test(link.text)) continue
        const url = allowedUrl(link.href, directoryRules)
        if (!url || url.href === index.url.href) continue
        url.search = ''
        listings.set(url.origin + url.pathname.replace(/\/$/, ''), url)
        if (listings.size >= 12) break
      }
      return Array.from(
        listings,
        ([address, url]) =>
          ({
            key:
              typeof config.listing === 'string' || config.listing.existing === address
                ? config.key
                : `${config.key}:${address}`,
            title: config.title,
            category: config.category,
            subtype: config.subtype,
            organization: config.organizer,
            location: config.location,
            featured: config.featured,
            field: config.field ?? null,
            workMode: null,
            region: /indonesia/i.test(config.location) ? 'indonesia' : 'international',
            description: config.description,
            discoveryUrl: index.url.href,
            listingUrl: url.href,
            listingRules: exact(url.href),
            applicationRules: config.apply.rules,
            inspect(page) {
              const content = htmlContent(page)
              const schedule = config.deadline.from === 'index' ? indexContent : content.text
              const date = schedule.match(config.deadline.pattern)?.[1]
              const opening = config.deadline.opensPattern && schedule.match(config.deadline.opensPattern)?.[1]
              const apply = links(page).find(
                (item) => config.apply.label.test(item.text) && allowedUrl(item.href, config.apply.rules),
              )
              const headline = `${content.heading} ${load(page.body)('title').text()}`
              const identity = typeof config.listing === 'string' ? `${headline} ${content.text}` : headline
              if (
                !date ||
                (config.deadline.opensPattern && !opening) ||
                !apply ||
                !matchesTitle(config.identity, identity) ||
                (config.eligibility && !config.eligibility.test(content.text)) ||
                (config.deadline.confirmInIndex && !indexContent.includes(date))
              )
                throw new CrawlError('programme title, deadline, or official link did not match')
              const deadline = deadlineFrom(date, config.deadline.offset, config.deadline.time)
              return {
                title: config.title,
                text: content.text,
                deadline,
                opensAt: opening
                  ? registrationOpens(opening, date, deadline, config.deadline.offset, config.deadline.opensTime)
                  : undefined,
                application: apply.href,
                status: 'dated-call',
                statusUrl: config.deadline.from === 'index' ? index.url.href : page.url.href,
              }
            },
            applicationMatches: config.apply.match,
          }) satisfies Candidate,
      )
    },
  }
}

const uiIndex = 'https://international.ui.ac.id/studex-opportunities/'
const uiRules = [{ host: 'international.ui.ac.id', path: /^\/(?:studex|colabs)-[a-z\d-]+\/?$/ }]
const uiApplyRules = [{ host: 'bit.ly', path: /^\/InternationalMobilityApplicationForm\/?$/i }, ...formLinks]
const uiForm = 'KgxdSLyzfECY-4JUCCWGVnJjxlC5GoRDqKiePCE1b4NUMUVQUk9QMDBIWDFNTjg5MlIwVTFIMzhYQy4u'

const ui: Source = {
  key: 'ui-exchange',
  async discover(crawler) {
    const index = await crawler.get(uiIndex, exact(uiIndex))
    const $ = load(index.body)
    const rows = $('tr')
      .toArray()
      .map((row) => $(row).find('td').toArray())
    if (!rows.some((cells) => cells.length >= 10)) throw new CrawlError('Universitas Indonesia exchange table changed')
    return rows
      .flatMap((cells) => {
        const [, name, country, host, date, , level, website, , status] = cells.map((cell) => words($(cell).text()))
        if (cells.length < 10 || status.toUpperCase() !== 'OPEN' || !/student exchange/i.test(name)) return []
        const page = allowedUrl($(cells[7]).find('a').attr('href') ?? website, uiRules, index.url)
        if (!page || !country || !host || !new RegExp(`^${datePattern}$`, 'i').test(date)) return []
        const title = `Student exchange at ${host}`
        const deadline = deadlineFrom(date, '+07:00')
        return [
          {
            key: `ui:${page.pathname}`,
            title,
            organization: 'Universitas Indonesia',
            location: country,
            region: /indonesia/i.test(country) ? ('indonesia' as const) : ('international' as const),
            featured: true,
            category: 'exchange' as const,
            subtype: 'Student exchange',
            field: null,
            workMode: null,
            description: `An outbound programme for Universitas Indonesia students. ${/graduate/i.test(level) && !/undergraduate/i.test(level) ? 'Open to postgraduate students.' : 'Check the official call for eligible degree levels.'}`,
            discoveryUrl: index.url.href,
            listingUrl: page.href,
            listingRules: uiRules,
            applicationRules: uiApplyRules,
            inspect(detail: Page) {
              const content = htmlContent(detail)
              const detailDate = content.text.match(
                new RegExp(`(?:at the latest on|application deadline:?|no later than) (${datePattern})`, 'i'),
              )?.[1]
              const apply = links(detail).find(
                (item) => /apply here/i.test(item.text) && allowedUrl(item.href, uiApplyRules),
              )
              if (
                !matchesTitle(host, content.heading) ||
                !/student exchange/i.test(content.heading) ||
                !detailDate ||
                deadlineFrom(detailDate, '+07:00') !== deadline ||
                !apply
              )
                throw new CrawlError('Universitas Indonesia exchange listing did not match its directory')
              return { title, text: content.text, application: apply.href, deadline, status: 'dated-call' as const }
            },
            applicationMatches(destination: Page) {
              return (
                destination.url.hostname === microsoftForms.host &&
                destination.url.searchParams.get('id') === uiForm &&
                /Microsoft Forms/i.test(destination.body) &&
                !/form (?:does not exist|is no longer available)/i.test(htmlContent(destination).text)
              )
            },
          } satisfies Candidate,
        ]
      })
      .slice(0, 30)
  },
}

const ugm = program({
  key: 'ugm-equity',
  title: 'UGM EQUITY International Student Exchange',
  identity: 'UGM EQUITY International Student Exchange',
  organizer: 'Universitas Gadjah Mada',
  category: 'exchange',
  subtype: 'University nomination',
  location: 'Yogyakarta, Indonesia',
  featured: true,
  description:
    'An inbound and outbound mobility programme. Applicants need a nomination from a faculty or partner school.',
  index: 'https://oia.ugm.ac.id/category/exchange-program/',
  listing:
    'https://oia.ugm.ac.id/2026/11/30/call-for-applications-ugm-equity-international-student-exchange-inbound-and-outbound-2026-2027/',
  corroborate: /UGM EQUITY International Student Exchange/i,
  deadline: { from: 'listing', pattern: /Nomination deadline\s*(\d{1,2} December 2026)/i, offset: '+07:00' },
  apply: {
    label: /ugm\.id\/EQUITYStudentApplicationForm/i,
    rules: [...exact('https://ugm.id/EQUITYStudentApplicationForm'), ...formLinks],
    match: (page) => /equity/i.test(htmlContent(page).text),
  },
})

const apricot = program({
  key: 'apricot-2027',
  title: 'APRICOT 2027',
  identity: 'APRICOT 2027',
  organizer: 'Asia Pacific Network Operators Group',
  category: 'conference',
  field: 'networking',
  subtype: 'Call for presentations',
  location: 'Hong Kong',
  featured: true,
  description: 'Submit a presentation on Internet operations, such as routing, IPv6, or network automation.',
  index: 'https://blog.apnic.net/2026/11/02/apricot-2027-registration-is-now-open-with-discounts-for-apnic-members/',
  listing: 'https://2027.apricot.net/programme/callforpresentations',
  corroborate: /APRICOT 2027/i,
  deadline: {
    from: 'listing',
    pattern: /Final Deadline for Submissions\s*(\d{1,2}(?:st|nd|rd|th)? January 2027)/i,
    offset: '+08:00',
  },
  apply: {
    label: /on[- ]line/i,
    rules: exact('https://papers.apricot.net/user/login.php'),
    match: (page) => {
      const content = htmlContent(page)
      return (
        page.url.searchParams.get('event') === '255' &&
        /APRICOT 2027/i.test(content.heading) &&
        /APNIC Paper Submission System/i.test(content.text)
      )
    },
  },
})

const kubeCon = program({
  key: 'kubecon-europe-2027',
  title: 'KubeCon + CloudNativeCon Europe 2027',
  identity: 'KubeCon + CloudNativeCon',
  organizer: 'Cloud Native Computing Foundation',
  category: 'conference',
  field: 'cloud-infrastructure',
  subtype: 'Attendee registration',
  location: 'Barcelona, Spain',
  featured: true,
  description:
    'A conference on Kubernetes and cloud infrastructure. The organiser publishes ticket prices and the schedule.',
  index: 'https://contribute.cncf.io/events/cfp/',
  listing: 'https://events.linuxfoundation.org/kubecon-cloudnativecon-europe/register/',
  corroborate: /KubeCon \+ CloudNativeCon Europe 2027/i,
  deadline: {
    from: 'listing',
    pattern: /Late\s*Feb\s+5\s*[–-]\s*(Mar(?:ch)?\s+18,\s+2027)/i,
    offset: '+01:00',
    time: '23:59:00',
  },
  apply: {
    label: /register now/i,
    rules: [
      ...exact('https://register.linuxfoundation.org/kccnc-eu-2027'),
      ...exact('https://register.linuxfoundation.org/event/kccnc-eu-2027/register'),
      ...exact('https://sso.linuxfoundation.org/samlp/1EMF8kGfs4UWbUjxtpVNHo6MwuXxkP5m'),
    ],
    match: (page) => {
      const content = htmlContent(page)
      const text = `${content.text} ${content.heading}`
      return (
        /KubeCon \+ CloudNativeCon Europe 2027/i.test(text) ||
        (page.url.hostname === 'sso.linuxfoundation.org' &&
          page.url.searchParams.get('e') === 'c9414769-2428-44e3-aa03-11d18f47a18e' &&
          /(?:log in|sign in)/i.test(text) &&
          /Linux Foundation/i.test(text))
      )
    },
  },
})

const utah = program({
  key: 'utah-asia-exchange-2027',
  title: 'University of Utah Asia Campus Student Exchange',
  identity: 'Exchange Students (Non-Degree Seeking)',
  organizer: 'University of Utah Asia Campus',
  category: 'exchange',
  subtype: 'Student exchange',
  location: 'Incheon, South Korea',
  featured: true,
  description:
    'Study for one semester in South Korea. The campus website lists the application fee and requirements for current students.',
  index: 'https://asiacampus.utah.edu/apply/',
  listing: 'https://asiacampus.utah.edu/apply/exchange-students/',
  corroborate: /Exchange Students/i,
  deadline: { from: 'listing', pattern: /Spring 2027\s*(January\s+15,\s+2027)/i, offset: '+09:00' },
  apply: {
    label: /apply now/i,
    rules: exact('https://futureu.admissions.utah.edu/apply/'),
    match: (page) => /Application Management/i.test(`${htmlContent(page).text} ${load(page.body)('title').text()}`),
  },
})

const cern = program({
  key: 'cern-openlab',
  title: 'CERN Openlab Summer Student Programme',
  identity: 'CERN Openlab Summer Student Programme',
  organizer: 'CERN',
  category: 'other',
  field: 'software',
  subtype: 'Research programme',
  location: 'Geneva, Switzerland',
  featured: true,
  description: 'A summer research programme for university students in computing and related fields.',
  index: 'https://careers.cern/programmes/summer-studentship/',
  listing: {
    rule: { host: 'careers.cern', path: /^\/jobs\/cern-openlab-summer-student-programme-20\d{2}\/?$/ },
    label: /CERN Openlab Summer Student Programme/i,
  },
  corroborate: /CERN Openlab Summer Student Programme/i,
  deadline: { from: 'listing', pattern: /Before (\d{2}\/01\/20\d{2}) at 23:59/i, offset: '+01:00', time: '23:59:00' },
  apply: {
    label: /apply now/i,
    rules: [
      {
        host: 'jobs.smartrecruiters.com',
        path: /^\/oneclick-ui\/company\/CERN\/publication\/[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}\/?$/i,
      },
    ],
    match: (page, listing) => {
      const year = listing.url.pathname.match(/(20\d{2})\/?$/)?.[1]
      return Boolean(year && matchesTitle(`CERN Openlab Summer Student Programme ${year}`, page.body))
    },
  },
})

const saifScholarship = program({
  key: 'saif-master-in-finance-scholarship-2027',
  title: 'SAIF Master of Finance Scholarship Applications',
  identity: 'MF Program Deadlines',
  organizer: 'Shanghai Advanced Institute of Finance, Shanghai Jiao Tong University',
  category: 'scholarship',
  subtype: 'Master’s scholarship',
  location: 'Shanghai, China',
  featured: true,
  description:
    'Funding consideration for international Master of Finance applicants. Chinese Government Scholarship applicants must submit both the SAIF form and the separate university application.',
  index: 'https://en.saif.sjtu.edu.cn/mf/faq',
  listing: 'https://en.saif.sjtu.edu.cn/mf/admissions/application-process',
  corroborate: /2nd \(Last\) Round CSC\/CGS application/i,
  deadline: {
    from: 'listing',
    pattern: new RegExp(
      String.raw`(${englishMonthFirst}) Also the deadline for 2nd \(Last\) Round CSC/CGS application`,
      'i',
    ),
    offset: '+08:00',
    confirmInIndex: true,
  },
  apply: {
    label: /apply\.saif\.sjtu\.edu\.cn/i,
    rules: exact('https://apply.saif.sjtu.edu.cn/user/login/saif/43'),
    match: (page) =>
      /SAIF MF Application System/i.test(load(page.body)('title').text()) && /Log In/i.test(htmlContent(page).text),
  },
})

const americanTech = program({
  key: 'palantir-american-tech-fellowship-2027',
  title: 'American Tech Fellowship',
  identity: 'American Tech Fellowship',
  organizer: 'Palantir Technologies',
  category: 'fellowship',
  subtype: 'Technology fellowship',
  location: 'United States · Online',
  featured: true,
  description:
    'A virtual training programme for eligible US applicants. The official call explains the participation requirements and schedule.',
  index: 'https://jobs.lever.co/palantir',
  listing: {
    rule: { host: 'jobs.lever.co', path: /^\/palantir\/[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}\/?$/i },
    label: /^American Tech Fellowship/i,
    existing: 'https://jobs.lever.co/palantir/0ccbe620-a3ef-41d1-a5c4-68e56b3c91d0',
  },
  corroborate: /American Tech Fellowship/i,
  deadline: {
    from: 'listing',
    pattern: new RegExp(String.raw`cohort (?:are|is) open(?: now)? through (${englishMonthFirst})`, 'i'),
    offset: '-05:00',
  },
  apply: {
    label: /^apply(?: for this job)?$/i,
    rules: [{ host: 'jobs.lever.co', path: /^\/palantir\/[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}\/apply\/?$/i }],
    match: (page, listing) =>
      page.url.pathname.replace(/\/$/, '') === listing.url.pathname.replace(/\/$/, '') + '/apply' &&
      /American Tech Fellowship/i.test(htmlContent(page).text),
  },
})

const apricotDirectory = 'https://apricot.net/?lang=en'
const workshopVenues = [
  { label: 'Hong Kong', location: 'Hong Kong', offset: '+08:00' },
  { label: 'Bangkok', location: 'Bangkok, Thailand', offset: '+07:00' },
  { label: 'Jakarta', location: 'Jakarta, Indonesia', offset: '+07:00' },
  { label: 'Kuala Lumpur', location: 'Kuala Lumpur, Malaysia', offset: '+08:00' },
  { label: 'Singapore', location: 'Singapore', offset: '+08:00' },
]

export function apnicWorkshopSource(now = () => new Date()): Source {
  return {
    key: 'apnic-academy-routing-2027',
    async discover(crawler) {
      const directory = await crawler.get(apricotDirectory, exact(apricotDirectory))
      const currentYear = now().getUTCFullYear()
      const editions = new Map<string, string>()
      for (const link of links(directory)) {
        const year = link.text.match(/^APRICOT (20\d{2})$/i)?.[1]
        if (!year || Number(year) < currentYear || Number(year) > currentYear + 2) continue
        const url = allowedUrl(link.href, [{ host: `${year}.apricot.net`, path: /^\/$/ }])
        if (url) editions.set(year, url.origin)
      }
      const checked = await Promise.allSettled(
        Array.from(editions, async ([year, origin]) => {
          const homepage = await crawler.get(`${origin}/`, exact(`${origin}/`))
          const eventCity = htmlContent(homepage).text.match(
            new RegExp(`The APRICOT ${year} Summit will (?:be held|take place)[^.]{0,140} in ([^.]+)\\.`, 'i'),
          )?.[1]
          const venue = workshopVenues.find(({ label }) => eventCity?.toLowerCase().startsWith(label.toLowerCase()))
          if (!venue) return []
          const fees = `${origin}/register/feeschedule`
          const listing = `${origin}/programme/apnicacademytraining`
          const officialLinks = links(homepage)
          if (![fees, listing].every((url) => officialLinks.some((link) => allowedUrl(link.href, exact(url)))))
            return []
          return program({
            key: `apnic-academy-routing-${year}`,
            title: `APNIC Academy Training at APRICOT ${year}`,
            identity: 'APNIC Academy Training',
            organizer: 'APNIC Academy',
            category: 'workshop',
            field: 'networking',
            subtype: 'Paid workshop',
            location: venue.location,
            featured: true,
            description:
              'Hands-on network training at APRICOT. Check the programme for workshop topics and prerequisites. Registration may close early if classes fill.',
            index: fees,
            listing,
            corroborate: /APNIC Academy Training/i,
            deadline: {
              from: 'index',
              pattern: new RegExp(String.raw`APNIC Academy Training registration closes on (${englishDate})`, 'i'),
              offset: venue.offset,
            },
            apply: {
              label: /^terms & register$/i,
              rules: exact(`${origin}/register/terms`),
              match: (page) =>
                new RegExp(`Registration for APRICOT ${year} is now open`, 'i').test(htmlContent(page).text) &&
                links(page).some(({ href, text }) => {
                  const registration = allowedUrl(href, [
                    { host: 'apnic.my.site.com', path: /^\/eventRegistration\/s\/?$/i },
                  ])
                  return (
                    /^register now$/i.test(text) &&
                    /^a[a-z\d]{17}$/i.test(registration?.searchParams.get('eventId') ?? '')
                  )
                }),
            },
          }).discover(crawler)
        }),
      )
      const completed = checked.filter((result) => result.status === 'fulfilled')
      if (!completed.length && checked[0]?.status === 'rejected') throw checked[0].reason
      return completed.flatMap(({ value }) => value)
    },
  }
}

const mozillaFellowship = program({
  key: 'mozilla-foundation-fellowship-2027',
  title: 'Mozilla Foundation Fellowship',
  identity: 'Call for Applications',
  organizer: 'Mozilla Foundation',
  category: 'fellowship',
  subtype: 'Technology fellowship',
  location: 'Worldwide',
  featured: true,
  description: 'A programme for technology builders. Submit a letter of intent to apply.',
  index: 'https://www.mozillafoundation.org/en/what-we-do/grantmaking/fellowship/',
  listing: {
    rule: {
      host: 'www.mozillafoundation.org',
      path: /^\/en\/what-we-do\/grantmaking\/fellowship\/20\d{2}-call-for-applications\/?$/,
    },
    label: /apply for a fellowship|call for applications/i,
  },
  corroborate: /Call for Applications/i,
  deadline: {
    from: 'listing',
    pattern: new RegExp(
      String.raw`Letter of Intent deadline:\s*(${englishMonthFirst}) at 11:59 PM Pacific \(UTC-8\)`,
      'i',
    ),
    offset: '-08:00',
    time: '23:59:00',
  },
  apply: {
    label: /submit your letter of intent/i,
    rules: [
      ...exact('https://mzl.la/fellowshipsLOI'),
      ...exact('https://mozillafoundation.tfaforms.net/w/fellowshipsLOI'),
    ],
    match: (page, listing) => {
      const year = listing.url.pathname.match(/(20\d{2})-call-for-applications/)?.[1]
      return Boolean(
        year &&
        new RegExp(`Fellowships? ${year}\\b`, 'i').test(htmlContent(page).heading) &&
        /<form\b/i.test(page.body),
      )
    },
  },
})

const telkomMerit = program({
  key: 'telkom-university-merit-scholarship',
  title: 'Telkom University Merit Scholarship',
  identity: 'Jalur Beasiswa Prestasi',
  organizer: 'Telkom University',
  category: 'scholarship',
  subtype: 'Undergraduate scholarship',
  location: 'Bandung, Indonesia',
  featured: true,
  description:
    'A merit route for high school graduates. Telkom University offers full or partial tuition support through this route.',
  index: 'https://smb.telkomuniversity.ac.id/',
  listing: 'https://smb.telkomuniversity.ac.id/jalur-seleksi/jalur-beasiswa-prestasi/',
  corroborate: /Telkom University/i,
  deadline: {
    from: 'listing',
    pattern: new RegExp(String.raw`Penutupan Pendaftaran\s+(${indonesianDate})`, 'i'),
    opensPattern: new RegExp(String.raw`Pembukaan Pendaftaran\s+(${indonesianDate})`, 'i'),
    offset: '+07:00',
  },
  apply: {
    label: /^daftar sekarang$/i,
    rules: exact('https://situ-adm.telkomuniversity.ac.id/admission/auth/signup'),
    // The signup page is a client-rendered app, so only its title and description are served.
    match: (page) =>
      /<title>\s*Student Admission Tel-U\s*<\/title>/i.test(page.body) &&
      /Penerimaan Mahasiswa Baru Telkom University/i.test(page.body),
  },
})

const umsPostgraduate = program({
  key: 'ums-postgraduate-scholarship',
  title: 'UMS Postgraduate Scholarship',
  identity: 'Pendaftaran & Pengajuan Beasiswa Pascasarjana',
  organizer: 'Universitas Muhammadiyah Surakarta',
  category: 'scholarship',
  subtype: 'Master’s scholarship',
  location: 'Surakarta, Indonesia',
  featured: true,
  description: 'Applicants to a UMS master’s programme can request funding through their admissions account.',
  index: 'https://pmb.ums.ac.id/',
  listing: 'https://pmb.ums.ac.id/program/magister/',
  corroborate: /Magister/i,
  deadline: {
    from: 'listing',
    pattern: new RegExp(
      String.raw`Pendaftaran & Pengajuan Beasiswa Pascasarjana \d{1,2} [a-z]+(?: 20\d{2})? [–-] (${indonesianDate})`,
      'i',
    ),
    opensPattern: /Pendaftaran & Pengajuan Beasiswa Pascasarjana (\d{1,2} [a-z]+(?: 20\d{2})?) [–-] /i,
    offset: '+07:00',
  },
  apply: {
    label: /ods\.ums\.ac\.id/i,
    rules: exact('https://ods.ums.ac.id/'),
    match: (page) =>
      /Penerimaan Mahasiswa Baru UMS/i.test(htmlContent(page).text) &&
      links(page).some(
        ({ href, text }) => href === 'https://ods.ums.ac.id/pasca/daftar/' && /^Program Magister/i.test(text),
      ),
  },
})

const arryman = program({
  key: 'isrsf-arryman-scholarship',
  title: 'Arryman Scholarship',
  identity: 'Arryman Scholarship',
  organizer: 'Indonesian Scholarship and Research Support Foundation',
  category: 'scholarship',
  subtype: 'Postgraduate scholarship',
  location: 'London, United Kingdom',
  featured: true,
  description:
    'An award for Indonesian citizens pursuing postgraduate study at SOAS University of London. Read the call for the supported disciplines and eligibility criteria.',
  index: 'https://isrsf.org/',
  listing: 'https://isrsf.org/arryman-scholarship-page',
  corroborate: /Arryman Scholarship is now open/i,
  deadline: {
    from: 'listing',
    pattern: new RegExp(String.raw`Application deadline:\s*(${englishMonthFirst})`, 'i'),
    offset: '+07:00',
  },
  apply: {
    label: /start filling out the application|form here/i,
    rules: exact('https://isrsf.org/form-beasiswa'),
    match: (page) =>
      /Arryman Scholarship/i.test(htmlContent(page).text) &&
      load(page.body)(`form[action="${page.url.origin}/form-beasiswa"] input[name="name"]`).length === 1,
  },
})

const andalasResearch = program({
  key: 'andalas-domestic-collaborative-research',
  title: 'Universitas Andalas Domestic Collaborative Research Call',
  identity: 'Penerimaan Proposal Riset Kolaborasi Dalam Negeri',
  organizer: 'Universitas Andalas',
  category: 'other',
  subtype: 'Research funding',
  location: 'Padang, Indonesia',
  featured: true,
  description:
    'Funding for collaborative research between Indonesian universities. The call explains which lecturers and partner institutions can submit a proposal.',
  index: 'https://lppm.unand.ac.id/pengumuman/',
  listing: {
    rule: {
      host: 'lppm.unand.ac.id',
      path: /^\/penerimaan-proposal-riset-kolaborasi-dalam-negeri-rkdn-program-equity-tahun-20\d{2}(?:-20\d{2})?\/?$/,
    },
    label: /^Penerimaan Proposal Riset Kolaborasi Dalam Negeri/i,
  },
  corroborate: /Riset Kolaborasi Dalam Negeri/i,
  deadline: {
    from: 'listing',
    pattern: new RegExp(
      String.raw`Periode pengajuan:\s*\d{1,2}(?: [a-z]+(?: 20\d{2})?)?\s*[–-]\s*(${indonesianDate})`,
      'i',
    ),
    opensPattern: /Periode pengajuan:\s*(\d{1,2}(?: [a-z]+(?: 20\d{2})?)?)\s*[–-]/i,
    offset: '+07:00',
  },
  apply: {
    label: /risetkolaborasi\.its\.ac\.id/i,
    rules: exact('https://risetkolaborasi.its.ac.id/'),
    match: (page) =>
      /Riset Kolaborasi Indonesia/i.test(htmlContent(page).text) &&
      load(page.body)('form input[type="password"]').length > 0,
  },
})

const hasanuddinResearch = program({
  key: 'hasanuddin-thematic-research-group',
  title: 'Universitas Hasanuddin Thematic Research Group Call',
  identity: 'Penerimaan Proposal Thematic Research Group',
  organizer: 'Universitas Hasanuddin',
  category: 'other',
  subtype: 'Research funding',
  location: 'Makassar, Indonesia',
  featured: true,
  description:
    'Universitas Hasanuddin invites eligible research groups to submit a proposal and budget through the university’s research portal.',
  index: 'https://lp2m.unhas.ac.id/',
  listing: {
    rule: {
      host: 'lp2m.unhas.ac.id',
      path: /^\/(?:pengumuman-)?penerimaan-proposal-thematic-research-group-trg-batch-\d+-tahun-20\d{2}\/?$/,
    },
    label: /Penerimaan Proposal Thematic Research Group/i,
  },
  corroborate: /Universitas Hasanuddin/i,
  deadline: {
    from: 'listing',
    pattern: new RegExp(String.raw`paling lambat tanggal (${indonesianDate}) pukul 23[.:]59 WITA`, 'i'),
    opensPattern:
      /Penerimaan Proposal TRG Batch \d+ dilaksanakan mulai tanggal (\d{1,2} [a-z]+(?: 20\d{2})?) s\.d\.? /i,
    offset: '+08:00',
    time: '23:59:00',
  },
  apply: {
    label: /pdlppm\.unhas\.ac\.id/i,
    rules: [...exact('https://pdlppm.unhas.ac.id/'), ...exact('https://pdlppm.unhas.ac.id/lform')],
    match: (page) =>
      /SIM LPPM\s*-\s*UNHAS/i.test(htmlContent(page).text) && load(page.body)('form input[type="password"]').length > 0,
  },
})

const techcomfestWeb = program({
  key: 'techcomfest-web-application',
  title: 'Techcomfest Web Application Competition',
  identity: 'Web Application',
  organizer: 'Polytechnic Computer Club, Politeknik Negeri Semarang',
  category: 'competition',
  field: 'software',
  subtype: 'IT competition',
  location: 'Semarang, Indonesia',
  featured: true,
  description:
    'A web application competition for high school and university students. The official rules cover team size, registration fees, and submission requirements.',
  index: 'https://techcomfest.ukmpcc.org/',
  listing: 'https://techcomfest.ukmpcc.org/competition/web-application',
  corroborate: /TECHCOMFEST 20\d{2}/i,
  deadline: {
    from: 'listing',
    pattern: new RegExp(String.raw`Gelombang Kedua Rp[\d.]+ \d{1,2} [a-z]+(?: 20\d{2})? [–-] (${indonesianDate})`, 'i'),
    opensPattern: /Gelombang Pertama Rp[\d.]+ (\d{1,2} [a-z]+(?: 20\d{2})?) [–-] /i,
    offset: '+07:00',
    confirmInIndex: true,
  },
  apply: {
    label: /^join the challenge$/i,
    rules: exact('https://techcomfest.ukmpcc.org/register'),
    match: (page, listing) => {
      const edition = load(listing.body)('title')
        .text()
        .match(/TECHCOMFEST 20\d{2}/i)?.[0]
      const registration = htmlContent(page)
      const form = load(page.body)('form[method="POST" i][action="https://techcomfest.ukmpcc.org/register"]')
      return Boolean(
        edition &&
        matchesTitle(edition, registration.heading) &&
        /Konfirmasi Password/i.test(registration.text) &&
        form.find('input[name="password"]').length === 1 &&
        form.find('input[name="password_confirmation"]').length === 1,
      )
    },
  },
})

const techLeagueSoftware = program({
  key: 'tech-league-software-development',
  title: 'Tech League Software Development Competition',
  identity: 'Software Development',
  organizer: 'GDG on Campus IPB University',
  category: 'competition',
  field: 'software',
  subtype: 'IT competition',
  location: 'Online, Indonesia',
  featured: true,
  description:
    'Teams of two to four build a software product. Indonesian university and school students are eligible. Check the brief for the current theme, technical requirements, and fees.',
  index: 'https://league.gdgocipb.com/',
  listing: 'https://league.gdgocipb.com/kategori/software-development',
  corroborate: /Tech League.*(?:masuk dengan akun Google|akun Google)/i,
  eligibility: /mahasiswa aktif (?:D3|D4|S1)/i,
  deadline: {
    from: 'index',
    pattern: new RegExp(String.raw`Pendaftaran tim dibuka sampai (?:[a-z]+, )?(${indonesianDate}), 23[.:]59 WIB`, 'i'),
    opensPattern: new RegExp(String.raw`Mulai (?:[a-z]+, )?(${indonesianDate}), 14[.:]00 WIB, bentuk tim`, 'i'),
    offset: '+07:00',
    time: '23:59:00',
    opensTime: '14:00:00',
  },
  apply: {
    label: /^daftar sekarang$/i,
    rules: exact('https://league.gdgocipb.com/daftar'),
    match: (page) => {
      const content = htmlContent(page)
      return (
        /Daftar Tech League.*GDGoC IPB/i.test(content.heading) &&
        /Menghubungkan akunmu|Masuk dengan Google/i.test(content.text)
      )
    },
  },
})

const ugmNetcomp = program({
  key: 'ugm-national-networking-competition',
  title: 'UGM National Networking Competition',
  identity: 'National Networking Competition',
  organizer: 'Universitas Gadjah Mada',
  category: 'competition',
  field: 'networking',
  subtype: 'Networking competition',
  location: 'Yogyakarta, Indonesia',
  featured: true,
  description:
    'A competition from the Internet Engineering Technology programme. Check current rules for the networking track and eligible participants.',
  index: 'https://tri.sv.ugm.ac.id/category/lomba-seminar/',
  listing: {
    rule: {
      host: 'tri.sv.ugm.ac.id',
      path: /^\/(?:netcomp(?:ugm|[-\d]*)|national-networking-competition(?:-[a-z0-9-]+)?)\/?$/,
    },
    label: /national networking competition|\bnetcomp\b/i,
  },
  corroborate: /Universitas Gadjah Mada/i,
  eligibility:
    /(?:networking (?:track|competition)|(?:lomba|kompetisi) (?:networking|jaringan))[^.;]{0,150}(?:\bmahasiswa\b|university students|open to the public|peserta umum)/i,
  deadline: {
    from: 'listing',
    pattern: new RegExp(
      String.raw`(?:registration deadline|batas (?:akhir )?pendaftaran|pendaftaran (?:ditutup|hingga))\s*:?\s*(${indonesianDate}|${englishDate}|${englishMonthFirst})`,
      'i',
    ),
    offset: '+07:00',
  },
  apply: {
    label: /^(?:daftar(?: sekarang)?|register(?: now)?|form(?:ulir)? pendaftaran|registration form)$/i,
    rules: [googleForms],
    match: (page, listing) => {
      const edition = htmlContent(listing).heading.match(/\b(\d+\.\d+)\b/)?.[1]
      const content = htmlContent(page)
      return Boolean(
        edition &&
        /NETCOMP|National Networking Competition/i.test(content.heading) &&
        content.heading.includes(edition),
      )
    },
  },
})

export function incCompetitionSource(now = () => new Date()): Source {
  const key = 'icpc-indonesia-national-contest'
  return {
    key,
    async discover(crawler) {
      const year = now().getUTCFullYear()
      const editions = await Promise.all(
        [year, year + 1].map(async (season) => {
          const directory = `https://icpc-idn.github.io/web-icpc/${season}/`
          const listing = `${directory}provincial/inc/`
          try {
            return await program({
              key: `${key}-${season}`,
              title: `ICPC Indonesia National Contest ${season}`,
              identity: `Indonesia National Contest (INC) ${season}`,
              organizer: 'ICPC Indonesia',
              category: 'competition',
              field: 'software',
              subtype: 'Competitive programming',
              location: 'Online, Indonesia',
              featured: true,
              description:
                'An algorithmic programming contest for eligible university teams. Coaches complete the official team registration.',
              index: directory,
              listing,
              corroborate: new RegExp(`ICPC Indonesia ${season}`, 'i'),
              eligibility: /Eligibility Rules|eligible university teams/i,
              deadline: {
                from: 'listing',
                pattern: new RegExp(String.raw`Registration:\s*${englishDate} to (${englishDate})`, 'i'),
                opensPattern: new RegExp(String.raw`Registration:\s*(${englishDate}) to `, 'i'),
                offset: '+07:00',
              },
              apply: {
                label: /^(?:registration flow|registration)$/i,
                rules: exact(`${listing}registration/`),
                match: (page) =>
                  /INC Registration/i.test(htmlContent(page).heading) &&
                  links(page).some(({ href }) => href === 'https://icpc.global/private/teamRegistration'),
              },
            }).discover(crawler)
          } catch (error) {
            if (error instanceof CrawlError && error.reason === 'HTTP 404') return []
            throw error
          }
        }),
      )
      return editions.flat()
    },
  }
}

const makassarHackathon: Source = {
  key: 'makassar-hackathon',
  async discover(crawler) {
    const listingUrl = 'https://hackathon.makassarkota.go.id/'
    const listingRules = exact(listingUrl)
    const listing = await crawler.get(listingUrl, listingRules)
    const $ = load(listing.body)
    const siteName = $('meta[property="og:site_name"]').attr('content') ?? ''
    const overview = $('meta[property="og:description"]').attr('content') ?? ''
    const year = siteName.match(/^Makassar Hackathon (20\d{2})$/i)?.[1]
    const script = $('script[type="module"][src]').attr('src')
    if (!year || !script || !/Pendaftaran/i.test(overview)) return []

    const assetRules = [{ host: listing.url.hostname, path: /^\/assets\/index-[\w-]+\.js$/ }]
    const asset = allowedUrl(script, assetRules, listing.url)
    if (!asset) throw new CrawlError('official event schedule could not be located')
    const published = await crawler.get(asset.href, assetRules)
    const registration = published.body.match(/\bregistrationUrl:"([^"]+)"/)?.[1]
    const eligible = published.body.match(/"(Terbuka untuk mahasiswa aktif, fresh graduate, developer[^"\n]+)"/i)?.[1]
    const schedule = published.body.match(
      /id:"open-registration",[^{}]{1,500}?startMs:Date\.parse\("(20\d{2}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+08:00)"\),endMs:Date\.parse\("(20\d{2}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+08:00)"\)/,
    )
    const applicationUrl = `https://forms.makassarkota.go.id/forms/makassar-hackathon-${year}`
    if (!registration || registration !== applicationUrl || !eligible || !schedule || !schedule[2].startsWith(year))
      throw new CrawlError('official registration window, eligibility, or form did not match')
    const applicationRules = exact(applicationUrl)
    const title = `Makassar Hackathon ${year}`
    return [
      {
        key: `makassar-hackathon:${year}`,
        title,
        category: 'competition',
        subtype: 'Hackathon',
        organization: 'Makassar City Government and GDG Makassar',
        location: 'Makassar, Indonesia',
        region: 'indonesia',
        featured: true,
        field: 'software',
        workMode: null,
        description:
          'A public competition for teams building software prototypes for Makassar. Each team needs at least one member with a Makassar identity card.',
        discoveryUrl: published.url.href,
        listingUrl,
        listingRules,
        applicationRules,
        inspect(page) {
          const source = load(page.body)
          if (!matchesTitle(title, source('title').text())) throw new CrawlError('official event title did not match')
          return {
            title,
            text: words(`${overview} ${eligible}`),
            deadline: schedule[2],
            opensAt: schedule[1],
            application: registration,
            status: 'dated-call',
            statusUrl: published.url.href,
          }
        },
        applicationMatches(page) {
          const form = load(page.body)
          return (
            matchesTitle(title, htmlContent(page).heading) &&
            form('link[rel="canonical"]').attr('href') === applicationUrl &&
            form('form').length > 0
          )
        },
      } satisfies Candidate,
    ]
  },
}

export const programSources = [
  ui,
  ugm,
  utah,
  apricot,
  kubeCon,
  saifScholarship,
  telkomMerit,
  umsPostgraduate,
  arryman,
  americanTech,
  mozillaFellowship,
  apnicWorkshopSource(),
  andalasResearch,
  hasanuddinResearch,
  techcomfestWeb,
  techLeagueSoftware,
  makassarHackathon,
  ugmNetcomp,
  incCompetitionSource(),
  cern,
]
