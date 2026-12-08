import assert from 'node:assert/strict'
import { afterEach, beforeEach, test } from 'node:test'
import { allowedUrl, CrawlError } from '../src/server/http'
import type { Crawler } from '../src/server/http'
import type { LlmFetch } from '../src/server/llm'
import { discoverSources } from '../src/server/source-discovery'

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

const about =
  'The university funds tuition and living costs for outstanding undergraduate students from every province of Indonesia.'

test('activates restricted institutional domains, queues others, and drops duplicates, unsafe, or unreachable URLs', async () => {
  const campus = 'https://beasiswa.example.ac.id/'
  const company = 'https://events.example.com/'
  const batches = [
    [
      { url: campus, organization: 'Example University', reason: 'Scholarships.' },
      { url: company, organization: 'Example Events', reason: 'Workshops.' },
      { url: 'https://10.0.0.1/', organization: 'Internal', reason: 'Private address.' },
      { url: 'http://insecure.example.org/', organization: 'Insecure', reason: 'No TLS.' },
      { url: 'https://offline.example.org/', organization: 'Offline', reason: 'Unreachable.' },
    ],
    [
      { url: `${campus}?utm_source=search`, organization: 'Example University', reason: 'Duplicate.' },
      { url: 'https://scholarships.example.edu.ng/', organization: 'Lookalike', reason: 'Open registry.' },
    ],
  ]
  const { fetcher, requests } = fakeModel({ source_search: () => ({ sources: batches.shift() ?? [] }) })
  const crawler = fixtureCrawler({
    [campus]: `<main>${about} ${about}</main>`,
    [company]: `<main>${about} ${about}</main>`,
    'https://scholarships.example.edu.ng/': `<main>${about} ${about}</main>`,
  })
  const found = await discoverSources(crawler, new Set(), { fetcher, year: 2026 })
  assert.deepEqual(
    found.map(({ url, status }) => [url, status]),
    [
      [campus, 'active'],
      [company, 'pending'],
      ['https://scholarships.example.edu.ng/', 'pending'],
    ],
  )
  assert.deepEqual(requests[0].plugins, [{ id: 'web', max_results: 6 }])
})
