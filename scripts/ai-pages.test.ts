import assert from 'node:assert/strict'
import { afterEach, beforeEach, test } from 'node:test'
import { officialPageSource, siteOf } from '../src/server/ai-pages'
import { allowedUrl, CrawlError } from '../src/server/http'
import type { Crawler } from '../src/server/http'
import type { LlmFetch } from '../src/server/llm'
import { verify } from '../src/server/verify'

function fixtureCrawler(pages: Record<string, string>): Crawler {
  return {
    async get(input, rules) {
      const url = allowedUrl(input, rules)
      assert.ok(url, `Request outside the rules: ${input}`)
      if (pages[url.href] === undefined) throw new CrawlError('HTTP 404')
      return { url, body: pages[url.href] }
    },
  }
}

function fakeModel(answers: Record<string, unknown | ((body: Record<string, unknown>) => unknown)>) {
  const requests: Array<Record<string, unknown>> = []
  const fetcher: LlmFetch = async (_url, init) => {
    const body = JSON.parse(String(init.body)) as Record<string, unknown>
    requests.push(body)
    const name = (body.response_format as { json_schema: { name: string } }).json_schema.name
    const answer = answers[name]
    assert.ok(answer !== undefined, `unexpected request ${name}`)
    const content = JSON.stringify(typeof answer === 'function' ? answer(body) : answer)
    return new Response(JSON.stringify({ choices: [{ message: { content } }] }))
  }
  return { fetcher, requests }
}

beforeEach(() => {
  process.env.OPENROUTER_API_KEY = 'test-key'
})
afterEach(() => {
  delete process.env.OPENROUTER_API_KEY
})

const now = new Date('2026-12-08T00:00:00Z')
const index = 'https://www.example.ac.id/scholarships/'
const detail = 'https://www.example.ac.id/scholarships/merit-2027'
const form = 'https://docs.google.com/forms/d/e/abc123/viewform'
const about =
  'The university funds tuition and living costs for outstanding undergraduate students from every province of Indonesia.'
const pages = {
  [index]: `<main><h1>Scholarships</h1><p>${about} ${about}</p>
    <a href="/scholarships/merit-2027">Merit Scholarship 2027</a>
    <a href="https://elsewhere.test/scam">Merit Scholarship 2027 mirror</a></main>`,
  [detail]: `<html><title>Merit Scholarship 2027</title><main><h1>Merit Scholarship 2027</h1><p>${about}</p>
    <p>Applications close on 15 January 2027 at 23:59 WIB.</p><a href="${form}">Apply here</a></main></html>`,
  [form]: '<html><title>Merit Scholarship 2027 application</title><main>Complete every field to apply.</main></html>',
}
const config = {
  url: index,
  organization: 'Example University',
  categories: ['scholarship' as const],
  location: 'Indonesia',
}
const listing = { listings: [{ link: 0, title: 'Merit Scholarship 2027', category: 'scholarship' }] }
const extraction = (overrides: Record<string, unknown> = {}) => ({
  open: true,
  titleQuote: 'Merit Scholarship 2027',
  deadlineQuote: 'Applications close on 15 January 2027 at 23:59 WIB.',
  deadlineDate: '2027-01-15',
  deadlineTime: '23:59',
  utcOffset: '+07:00',
  applicationLink: 0,
  location: 'Indonesia',
  summary: 'Full funding for outstanding Indonesian undergraduates.',
  ...overrides,
})

test('publishes a call only after the quoted deadline and numbered application link check out', async () => {
  const { fetcher, requests } = fakeModel({ official_listings: listing, official_listing_detail: extraction() })
  const crawler = fixtureCrawler(pages)
  const [candidate, ...rest] = await officialPageSource(config, { fetcher }).discover(crawler)
  assert.equal(rest.length, 0)
  const opportunity = await verify(candidate, crawler, now)
  assert.equal(opportunity.category, 'scholarship')
  assert.equal(opportunity.deadline, '2027-01-15T16:59:00.000Z')
  assert.equal(opportunity.applicationUrl, form)
  assert.equal(opportunity.description, 'Full funding for outstanding Indonesian undergraduates.')
  const offered = String((requests[0].messages as Array<{ content: string }>)[1].content)
  assert.doesNotMatch(offered, /elsewhere\.test/)
})

test('rejects invented deadlines, mismatched dates, and links the page does not offer', async () => {
  const crawler = fixtureCrawler(pages)
  for (const [overrides, reason] of [
    [{ deadlineQuote: 'Applications close on 30 January 2027.' }, /could not quote/],
    [{ deadlineDate: '2027-01-30' }, /did not match the quoted date/],
    [{ applicationLink: 7 }, /application path/],
    [{ open: false }, /could not quote/],
  ] as const) {
    const { fetcher } = fakeModel({ official_listings: listing, official_listing_detail: extraction(overrides) })
    const [candidate] = await officialPageSource(config, { fetcher }).discover(crawler)
    await assert.rejects(verify(candidate, crawler, now), reason)
  }
})

test('ignores listings with titles missing from the page or categories outside the source', async () => {
  const { fetcher } = fakeModel({
    official_listings: {
      listings: [
        { link: 0, title: 'Presidential Scholarship 2027', category: 'scholarship' },
        { link: 0, title: 'Merit Scholarship 2027', category: 'fellowship' },
        { link: 5, title: 'Merit Scholarship 2027', category: 'scholarship' },
      ],
    },
  })
  assert.deepEqual(await officialPageSource(config, { fetcher }).discover(fixtureCrawler(pages)), [])
})

test('groups subdomains under the organizer’s registrable domain', () => {
  assert.equal(siteOf('oia.ugm.ac.id'), 'ugm.ac.id')
  assert.equal(siteOf('www.mext.go.jp'), 'mext.go.jp')
  assert.equal(siteOf('events.linuxfoundation.org'), 'linuxfoundation.org')
  assert.equal(siteOf('someone.github.io'), 'someone.github.io')
  assert.equal(siteOf('www.example.co.uk'), 'example.co.uk')
})
