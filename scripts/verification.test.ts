import assert from 'node:assert/strict'
import { test } from 'node:test'
import { allowedUrl, createCrawler, isPublicAddress } from '../src/server/http'
import {
  classifyEmployment,
  classifyField,
  classifyWorkMode,
  entryLevel,
  remoteOpenToIndonesia,
} from '../src/server/classification'
import type { Crawler, Page } from '../src/server/http'
import { deadlineFrom } from '../src/server/programs'
import { excerpt } from '../src/server/text'
import { htmlContent, opportunityId, recentlyVerified, verify } from '../src/server/verify'
import type { Candidate } from '../src/server/verify'

const title = 'Software Engineering Internship'
const candidate: Candidate = {
  key: 'example:1',
  title,
  organization: 'Example University',
  category: 'internship',
  subtype: 'Internship',
  location: 'Jakarta, Indonesia',
  region: 'indonesia',
  featured: false,
  description: '',
  field: 'software',
  workMode: 'hybrid',
  discoveryUrl: 'https://jobs.example.org/openings',
  listingUrl: 'https://jobs.example.org/detail/1',
  listingRules: [{ host: 'jobs.example.org', path: /^\/detail\/1$/ }],
  applicationRules: [{ host: 'jobs.example.org', path: /^\/apply\/1$/ }],
  inspect: () => ({
    title,
    text: 'A verified opening for current students. Apply using the recruitment portal. You will work on software delivery and mentoring.',
    application: 'https://jobs.example.org/apply/1',
    deadline: '2027-01-05T16:59:59.000Z',
    status: 'dated-call',
  }),
}
const date = new Date('2026-12-07T00:00:00Z')

function crawler(
  application: Page = {
    url: new URL('https://jobs.example.org/apply/1'),
    body: `<main><h1>${title}</h1><p>Enter information to apply.</p></main>`,
  },
): Crawler {
  return {
    get: async (url) => (url.includes('/apply/') ? application : { url: new URL(url), body: '<h1>Official role</h1>' }),
  }
}

test('exposes evidence only after all verification checks pass', async () => {
  const result = await verify(candidate, crawler(), date)
  assert.equal(result.evidence.length, 4)
  assert.equal(result.applicationUrl, 'https://jobs.example.org/apply/1')
  assert.equal(result.verifiedAt, date.toISOString())
  assert.equal(result.field, 'software')
  assert.equal(result.workMode, 'hybrid')
  assert.equal(result.description, 'You will work on software delivery and mentoring.')
})

test('summarizes a listing from its own sentences, starting at the role description', () => {
  const text =
    'Acme builds payment rails for Southeast Asia. Visit https://acme.example/jobs for more roles. ABOUT THE ROLE In this role you will design APIs for merchant onboarding. You will work with a team of five engineers in Jakarta. Benefits include health insurance and a learning budget for every employee.'
  assert.equal(
    excerpt(text, 120),
    'In this role you will design APIs for merchant onboarding. You will work with a team of five engineers in Jakarta.',
  )
  assert.equal(excerpt('Short. Lines only. No detail here.'), '')
  assert.equal(excerpt('Acme was founded in 2010 and serves banks across the region with care.'), '')
})

test('rejects closed application form, expired deadlines, and title mismatches', async () => {
  await assert.rejects(
    verify(
      candidate,
      crawler({
        url: new URL('https://jobs.example.org/apply/1'),
        body: `<main>${title}: No longer accepting responses</main>`,
      }),
      date,
    ),
    /closed/,
  )
  await assert.rejects(verify(candidate, crawler(), new Date('2027-01-06')), /deadline/)
  await assert.rejects(verify({ ...candidate, title: 'Design Internship' }, crawler(), date), /identity/)
})

test('rejects lookalike domains, path escapes and third-party application links', async () => {
  const rules = candidate.applicationRules
  assert.equal(allowedUrl('https://jobs.example.org.attacker.test/apply/1', rules), undefined)
  assert.equal(allowedUrl('https://jobs.example.org@attacker.test/apply/1', rules), undefined)
  assert.equal(allowedUrl('https://jobs.example.org/apply%2f1', rules), undefined)
  await assert.rejects(
    verify(
      {
        ...candidate,
        inspect: async (page, worker) => ({
          ...(await candidate.inspect(page, worker)),
          application: 'https://unrelated.test/apply/1',
        }),
      },
      crawler(),
      date,
    ),
    /application path/,
  )
})

test('retains the organizer time zone and rejects rollover calendar dates', () => {
  assert.equal(deadlineFrom('27 Decmeber 2026', '+07:00'), '2026-12-27T16:59:59.000Z')
  assert.equal(deadlineFrom('21/01/2027', '+01:00', '23:59:00'), '2027-01-21T22:59:00.000Z')
  assert.throws(() => deadlineFrom('31 February 2027', '+07:00'), /invalid calendar date/)
})

test('requires a supported field for jobs and conferences while allowing general exchanges', async () => {
  await assert.rejects(verify({ ...candidate, field: null }, crawler(), date), /outside the supported fields/)
  await assert.rejects(
    verify({ ...candidate, category: 'conference', field: null }, crawler(), date),
    /outside the supported fields/,
  )
  const exchange = await verify({ ...candidate, category: 'exchange', field: null, workMode: null }, crawler(), date)
  assert.equal(exchange.field, null)
})

test('groups mobile, design, and product roles into their own fields', () => {
  for (const title of ['Android Developer', 'iOS Engineer', 'Flutter Developer', 'Mobile App Developer'])
    assert.equal(classifyField(title), 'mobile', title)
  for (const title of ['UI/UX Designer', 'Product Designer', 'UX Researcher', 'UI Designer Intern'])
    assert.equal(classifyField(title), 'ui-ux', title)
  for (const title of ['Product Manager', 'Associate Product Owner', 'IT Project Manager', 'Scrum Master'])
    assert.equal(classifyField(title), 'product', title)
  assert.equal(classifyField('Project Manager', 'Engineering'), 'product')
  assert.equal(classifyField('Project Manager', 'Construction'), null)
  assert.equal(classifyField('Project Manager'), null)
  assert.equal(classifyField('Product Marketing Manager'), null)
  assert.equal(classifyField('Graphic Designer'), null)
})

test('groups software roles and rejects AI, unrelated, and 3D roles', () => {
  assert.equal(classifyField('Backend Engineering Intern'), 'software')
  assert.equal(classifyField('Frontend Developer'), 'software')
  assert.equal(classifyField('Senior Full-stack Engineer'), 'software')
  assert.equal(classifyField('Kubernetes Platform Engineer'), 'cloud-infrastructure')
  assert.equal(classifyField('Network Engineer'), 'networking')
  assert.equal(classifyField('Embedded Software Engineer'), 'iot')
  assert.equal(classifyField('Junior 2D Artist'), '2d-art')
  for (const title of ['Programmer PHP', 'QA Engineer', 'Junior Tester Automation', 'SDET'])
    assert.equal(classifyField(title), 'software', title)
  assert.equal(classifyField('Linux System Administrator'), 'cloud-infrastructure')
  assert.equal(classifyField('Penetration Tester'), null)
  assert.equal(classifyField('System Analyst'), null)
  assert.equal(classifyField('Software Engineer, AI Platform'), null)
  assert.equal(classifyField('Frontend Developer', 'UX Design'), 'software')
  assert.equal(classifyField('Marketing Intern'), null)
  assert.equal(classifyField('3D Character Artist'), null)
})

test('normalizes explicit employment types and prioritizes contracts over generic full-time hours', () => {
  assert.equal(classifyEmployment('Software Engineer', 'FullTime'), 'full-time')
  assert.equal(classifyEmployment('Software Engineer (Fixed-term)', 'FullTime'), 'contract')
  assert.equal(classifyEmployment('2D Artist', 'Contract'), 'contract')
  assert.equal(classifyEmployment('Network Engineer', 'Full-time: Experienced'), 'full-time')
  assert.equal(classifyEmployment('Cloud Engineering Intern', 'Temporary'), 'internship')
  assert.equal(classifyEmployment('Software Engineer', 'PartTime'), null)
  assert.equal(classifyEmployment('Software Engineer'), null)
})

test('requires workplace evidence instead of interpreting a city as on-site', () => {
  assert.equal(classifyWorkMode('', 'Jakarta, Indonesia', 'Software Engineer'), null)
  assert.equal(classifyWorkMode('OnSite', 'Jakarta, Indonesia', 'Software Engineer'), 'onsite')
  assert.equal(classifyWorkMode('Remote', 'Asia Pacific', 'Software Engineer'), 'remote')
  assert.equal(classifyWorkMode('Hybrid', 'New York', 'Software Engineer'), 'hybrid')
  assert.equal(classifyWorkMode('', 'Remote, Europe', 'Software Engineer'), 'remote')
  assert.equal(classifyWorkMode('', 'Remote or Hybrid', 'Software Engineer'), null)
  assert.equal(classifyWorkMode('', 'London (not remote)', 'Software Engineer'), null)
})

test('publishes scholarships, fellowships, and workshops under separate categories', async () => {
  const categories = ['scholarship', 'fellowship', 'workshop'] as const
  const listings = await Promise.all(
    categories.map((category) =>
      verify(
        { ...candidate, category, key: `${candidate.key}:${category}`, field: null, workMode: null },
        crawler(),
        date,
      ),
    ),
  )
  assert.deepEqual(
    listings.map((listing) => listing.category),
    categories,
  )
  assert.equal(new Set(listings.map((listing) => listing.id)).size, categories.length)
})

test('follows robots.txt redirects, treats client errors as unrestricted and server errors as unavailable', async () => {
  const rules = [{ host: 'feed.example.org', path: /^\/jobs$/ }]
  const robots = (responses: Record<string, Response | (() => Response)>) =>
    createCrawler(async (url) => {
      const response = responses[url.href] ?? new Response('ok')
      return typeof response === 'function' ? response() : response
    }).get('https://feed.example.org/jobs', rules)
  const moved = (location: string) => () => new Response(null, { status: 308, headers: { location } })

  assert.equal((await robots({ 'https://feed.example.org/robots.txt': new Response('', { status: 401 }) })).body, 'ok')
  await assert.rejects(robots({ 'https://feed.example.org/robots.txt': new Response('', { status: 503 }) }), /HTTP 503/)
  await assert.rejects(
    robots({
      'https://feed.example.org/robots.txt': moved('https://www.example.org/robots.txt'),
      'https://www.example.org/robots.txt': new Response('User-agent: *\nDisallow: /jobs'),
    }),
    /blocked by robots/,
  )
  assert.equal(
    (await robots({ 'https://feed.example.org/robots.txt': moved('http://feed.example.org/admission/') })).body,
    'ok',
  )
  for (const location of ['http://www.example.org/robots.txt', 'https://127.0.0.1/robots.txt']) {
    await assert.rejects(
      robots({ 'https://feed.example.org/robots.txt': moved(location) }),
      /redirect could not be followed safely/,
    )
  }
})

test('reuses recent pages within a crawl but keeps only a bounded number of them', async () => {
  const hosts = Array.from({ length: 65 }, (_, index) => `board${index}.example.org`)
  const rules = hosts.map((host) => ({ host, path: /^\/jobs$/ }))
  const fetched: string[] = []
  const crawler = createCrawler(async (url) => {
    if (url.pathname === '/jobs') fetched.push(url.hostname)
    return new Response('ok')
  })
  await Promise.all(hosts.map((host) => crawler.get(`https://${host}/jobs`, rules)))
  await crawler.get(`https://${hosts[64]}/jobs`, rules)
  assert.equal(fetched.length, 65)
  await crawler.get(`https://${hosts[0]}/jobs`, rules)
  assert.equal(fetched.length, 66)
})

test('rejects IP literals and non-public resolved addresses', () => {
  const rules = [{ host: '127.0.0.1', path: /^\// }]
  assert.equal(allowedUrl('https://127.0.0.1/', rules), undefined)
  for (const address of [
    '127.0.0.1',
    '10.1.2.3',
    '169.254.169.254',
    '192.168.1.1',
    '::1',
    'fd00::1',
    '::ffff:10.0.0.1',
  ])
    assert.equal(isPublicAddress(address), false, address)
  for (const address of ['104.16.0.1', '2606:4700::1']) assert.equal(isPublicAddress(address), true, address)
})

test('page text skips an empty skip-link target and reads the main content', () => {
  const page = {
    url: new URL('https://acme.recruitee.com/o/backend'),
    body: '<body><div id="content"></div><main><h1>Backend Developer</h1><p>Build payment services.</p></main></body>',
  } as Page
  assert.deepEqual(htmlContent(page), {
    heading: 'Backend Developer',
    text: 'Backend Developer Build payment services.',
  })
})

test('remote roles count as open to Indonesia only when the listing hires there', () => {
  const open = [
    ['Remote', 'We hire from anywhere in the world and pay in USD.'],
    ['Remote - APAC', 'Join our platform team.'],
    ['Worldwide', 'Async team across twelve time zones.'],
    ['Remote', 'Candidates in Indonesia, Vietnam or the Philippines are welcome.'],
    ['Jakarta, Indonesia', 'Hybrid office near Sudirman.'],
  ]
  const closed = [
    ['Remote - US', 'Work from anywhere in the United States.'],
    ['Remote', 'You must be located in the US or Canada.'],
    ['Remote', 'Applicants must be authorized to work in the United States.'],
    ['Remote, Worldwide', 'This role is US-only due to payroll rules.'],
    ['Remote', 'Join our backend team building payments.'],
    ['Singapore / Remote', 'Hiring across Asia-Pacific.'],
  ]
  for (const [location, text] of open) assert.equal(remoteOpenToIndonesia(location, text), true, location + ': ' + text)
  for (const [location, text] of closed)
    assert.equal(remoteOpenToIndonesia(location, text), false, location + ': ' + text)
})

test('keeps a recent verification for 6 to 12 hours, spread by listing, and never past the deadline', () => {
  const now = Date.parse('2026-12-10T12:00:00Z')
  const hoursAgo = (hours: number) => new Date(now - hours * 3_600_000).toISOString()
  const ids = Array.from({ length: 50 }, (_, index) => opportunityId(`listing-${index}`))
  for (const id of ids) {
    assert.equal(recentlyVerified({ id, verifiedAt: hoursAgo(5.9), deadline: null }, now), true)
    assert.equal(recentlyVerified({ id, verifiedAt: hoursAgo(12), deadline: null }, now), false)
  }
  assert.ok(new Set(ids.map((id) => recentlyVerified({ id, verifiedAt: hoursAgo(9), deadline: null }, now))).size === 2)
  assert.equal(recentlyVerified({ id: ids[0], verifiedAt: hoursAgo(1), deadline: hoursAgo(0.5) }, now), false)
  assert.equal(opportunityId('listing-0'), ids[0])
  assert.match(ids[0], /^[0-9a-f]{24}$/)
})

test('marks internships, junior titles, and graduate-friendly text as entry level', () => {
  assert.equal(entryLevel('internship', 'Senior Software Engineer Intern', ''), true)
  for (const title of [
    'Junior Backend Developer',
    'Associate Product Manager',
    'Graduate Software Engineer',
    'Software Engineer I',
  ])
    assert.equal(entryLevel('full-time', title, ''), true, title)
  assert.equal(entryLevel('full-time', 'Software Engineer', 'Fresh graduates are welcome to apply.'), true)
  assert.equal(entryLevel('full-time', 'Software Engineer', 'Pengalaman 0-1 tahun.'), true)
  assert.equal(entryLevel('contract', 'Mobile Developer', 'Up to 2 years of experience.'), true)
  assert.equal(entryLevel('full-time', 'Senior Software Engineer', 'Fresh graduates are welcome.'), false)
  assert.equal(entryLevel('full-time', 'Lead Product Designer', ''), false)
  assert.equal(entryLevel('full-time', 'Software Engineer II', 'entry-level'), false)
  assert.equal(entryLevel('full-time', 'Product Manager', 'Fresh graduates welcome.'), false)
  assert.equal(entryLevel('full-time', 'Software Engineer', 'At least 3 years of experience.'), false)
})
