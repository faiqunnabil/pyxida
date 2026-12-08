import assert from 'node:assert/strict'
import { test } from 'node:test'
import { classifyEmployment } from '../src/server/classification'
import { confsTechSource, ctftimeSource, kalibrr } from '../src/server/feeds'
import { allowedUrl, CrawlError } from '../src/server/http'
import type { Crawler } from '../src/server/http'
import { verify } from '../src/server/verify'

function fixtureCrawler(pages: Record<string, string>, prefix = false): Crawler {
  return {
    async get(input, rules) {
      const url = allowedUrl(input, rules)
      assert.ok(url, `Request outside the rules: ${input}`)
      const key = prefix ? Object.keys(pages).find((page) => url.href.startsWith(page)) : url.href
      if (!key || pages[key] === undefined) throw new CrawlError('HTTP 404')
      return { url, body: pages[key] }
    },
  }
}

const filler =
  'The employer describes responsibilities, required experience, benefits, and the hiring process in detail.'
const now = new Date('2026-12-08T00:00:00Z')

function kalibrrJob(id: number, overrides: Record<string, unknown> = {}) {
  return {
    id,
    name: 'Junior Software Developer',
    slug: 'junior-software-developer',
    tenure: 'Contractual',
    visibility: 'public',
    apply_redirect_url: null,
    is_hybrid: true,
    is_work_from_home: false,
    application_end_date: '2027-01-24T17:00:00+00:00',
    company: { code: 'pt-example', name: 'PT Example' },
    google_location: { address_components: { city: 'Jakarta Pusat', country: 'Indonesia' } },
    ...overrides,
  }
}

test('publishes Kalibrr roles with the employer deadline and skips external application redirects', async () => {
  const listing = 'https://www.kalibrr.com/c/pt-example/jobs/1/junior-software-developer'
  const crawler = fixtureCrawler(
    {
      'https://www.kalibrr.com/kjs/job_board/search': JSON.stringify({
        jobs: [kalibrrJob(1), kalibrrJob(2, { apply_redirect_url: 'https://elsewhere.test/apply' })],
      }),
      [listing]: `<html><title>Junior Software Developer Job Openings at PT Example</title><main><h1>Junior Software Developer</h1><p>${filler}</p></main></html>`,
      [`${listing}/apply`]:
        '<html><title>Junior Software Developer Job Openings at PT Example</title><main>Apply</main></html>',
    },
    true,
  )
  const candidates = await kalibrr.discover(crawler)
  assert.equal(candidates.length, 1)
  const opportunity = await verify(candidates[0], crawler, now)
  assert.equal(opportunity.category, 'contract')
  assert.equal(opportunity.workMode, 'hybrid')
  assert.equal(opportunity.region, 'indonesia')
  assert.equal(opportunity.deadline, '2027-01-24T17:00:00.000Z')
  assert.equal(opportunity.applicationUrl, `${listing}/apply`)
})

test('reads contractual tenure as contract work', () => {
  assert.equal(classifyEmployment('Network Engineer', 'Contractual'), 'contract')
})

function ctfFeed(events: Array<Record<string, unknown>>) {
  return JSON.stringify(
    events.map((event, index) => ({
      title: 'nightCTF 2026',
      url: 'https://ctf.example.org/',
      ctftime_url: `https://ctftime.org/event/${index + 1}/`,
      restrictions: 'Open',
      onsite: false,
      location: '',
      start: '2026-12-20T12:00:00+00:00',
      organizers: [{ name: 'Example Team' }],
      description: 'A jeopardy CTF.',
      ...event,
    })),
  )
}

test('requires CTFtime to link the official site and keeps on-site events outside Indonesia out', async () => {
  const pages = {
    'https://ctftime.org/api/v1/events/': ctfFeed([{}, { onsite: true, location: 'Berlin, Germany' }]),
    'https://ctftime.org/event/1/': `<h2>nightCTF 2026</h2><main><p>${filler}</p><a href="https://ctf.example.org/">https://ctf.example.org/</a></main>`,
    'https://ctf.example.org/': '<main><h1>nightCTF</h1><p>Register your team.</p></main>',
  }
  const source = ctftimeSource(() => now)
  const candidates = await source.discover(fixtureCrawler(pages, true))
  assert.equal(candidates.length, 1)
  const opportunity = await verify(candidates[0], fixtureCrawler(pages, true), now)
  assert.equal(opportunity.category, 'competition')
  assert.equal(opportunity.deadline, '2026-12-20T12:00:00.000Z')

  const unlinked = { ...pages, 'https://ctftime.org/event/1/': `<h2>nightCTF 2026</h2><main><p>${filler}</p></main>` }
  await assert.rejects(verify(candidates[0], fixtureCrawler(unlinked, true), now), /official site/)
})

test('lists open conference calls for papers and tolerates missing topic files', async () => {
  const feed = 'https://raw.githubusercontent.com/tech-conferences/conference-data/main/conferences/2026/devops.json'
  const conference = {
    name: 'DevOpsDays Jakarta',
    url: 'https://devopsdays.example.org/jakarta',
    cfpUrl: 'https://sessionize.com/devopsdays-jakarta',
    cfpEndDate: '2026-12-31',
    startDate: '2027-03-01',
    city: 'Jakarta',
    country: 'Indonesia',
  }
  const pages = {
    [feed]: JSON.stringify([conference, { ...conference, url: 'https://old.example.org/', cfpEndDate: '2026-11-01' }]),
    [conference.url]: `<main><h1>DevOpsDays Jakarta</h1><p>${filler}</p></main>`,
    [conference.cfpUrl]: '<main><h1>DevOpsDays Jakarta call for papers</h1><p>Submit a session proposal.</p></main>',
  }
  const candidates = await confsTechSource(() => now).discover(fixtureCrawler(pages))
  assert.equal(candidates.length, 1)
  const opportunity = await verify(candidates[0], fixtureCrawler(pages), now)
  assert.equal(opportunity.field, 'cloud-infrastructure')
  assert.equal(opportunity.region, 'indonesia')
  assert.equal(opportunity.deadline, '2026-12-31T00:00:00.000Z')
})
