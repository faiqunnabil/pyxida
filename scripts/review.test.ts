import assert from 'node:assert/strict'
import { afterEach, beforeEach, test } from 'node:test'
import type { Opportunity } from '../src/opportunity'
import { defaultModel } from '../src/server/llm'
import type { LlmFetch } from '../src/server/llm'
import { review } from '../src/server/review'

const completion = (content: string, status = 200) =>
  new Response(JSON.stringify({ model: 'test/model', choices: [{ message: { content } }] }), { status })

function fakeOpenRouter(...responses: Array<Response | Error>) {
  const calls: Array<{ url: string; body: Record<string, unknown>; headers: Headers }> = []
  const fetcher: LlmFetch = async (url, init) => {
    calls.push({ url, body: JSON.parse(String(init.body)), headers: new Headers(init.headers) })
    const next = responses.shift()
    assert.ok(next, 'unexpected OpenRouter call')
    if (next instanceof Error) throw next
    return next
  }
  return { fetcher, calls }
}

beforeEach(() => {
  process.env.OPENROUTER_API_KEY = 'test-key'
  process.env.OPENROUTER_MODEL = 'test/paid-model'
})
afterEach(() => {
  delete process.env.OPENROUTER_API_KEY
})

const job: Opportunity = {
  id: 'abc',
  category: 'full-time',
  subtype: 'Full-time',
  title: 'Backend Engineer',
  organization: 'Example',
  location: 'Jakarta, Indonesia',
  region: 'indonesia',
  openToIndonesia: true,
  entryLevel: false,
  featured: false,
  field: 'software',
  workMode: null,
  description: '',
  deadline: null,
  verifiedAt: '2026-12-08T00:00:00.000Z',
  listingUrl: 'https://jobs.example.org/1',
  applicationUrl: 'https://jobs.example.org/1/apply',
  evidence: [],
  review: null,
  firstSeenAt: null,
}
const listing =
  'Backend Engineer at Example. This is a 12-month fixed-term contract. The team works in a hybrid arrangement from Jakarta. Build APIs.'
const verdict = (overrides: Record<string, unknown> = {}) =>
  completion(
    JSON.stringify({
      open: true,
      legitimate: true,
      concernQuote: '',
      employment: 'contract',
      employmentQuote: '12-month fixed-term contract',
      workMode: 'hybrid',
      workModeQuote: 'hybrid arrangement',
      summary: 'A contract backend role in Jakarta building APIs.',
      ...overrides,
    }),
  )

test('fills an unlabelled job only from phrases quoted verbatim in the listing', async () => {
  const confirmed = await review(job, listing, { needsEmployment: true, fetcher: fakeOpenRouter(verdict()).fetcher })
  assert.equal(confirmed.category, 'contract')
  assert.equal(confirmed.subtype, 'Contract')
  assert.equal(confirmed.workMode, 'hybrid')
  assert.equal(confirmed.description, 'A contract backend role in Jakarta building APIs.')
  assert.equal(confirmed.review?.model, 'test/paid-model')

  const invented = fakeOpenRouter(verdict({ employmentQuote: 'permanent position', employment: 'full-time' }))
  await assert.rejects(review(job, listing, { needsEmployment: true, fetcher: invented.fetcher }), /employment type/)

  const mismatched = fakeOpenRouter(verdict({ workModeQuote: 'from Jakarta', workMode: 'onsite' }))
  assert.equal((await review(job, listing, { fetcher: mismatched.fetcher })).workMode, null)

  const chatty = fakeOpenRouter(verdict({ summary: 'I have the listing. What would you like to know?' }))
  assert.equal((await review(job, listing, { fetcher: chatty.fetcher })).description, job.description)
})

test('spends a free model only on jobs that would be dropped without it', async () => {
  process.env.OPENROUTER_MODEL = defaultModel
  const labelled = { ...job, category: 'contract' as const }
  assert.equal(await review(labelled, listing, { fetcher: fakeOpenRouter().fetcher }), labelled)
  const confirmed = await review(job, listing, { needsEmployment: true, fetcher: fakeOpenRouter(verdict()).fetcher })
  assert.equal(confirmed.review?.model, defaultModel)
})

test('drops a listing only when the model quotes proof of closure or fraud', async () => {
  const closedText = `${listing} Applications are closed for this round.`
  const proven = fakeOpenRouter(verdict({ open: false, concernQuote: 'Applications are closed for this round.' }))
  await assert.rejects(review(job, closedText, { fetcher: proven.fetcher }), /closed/)

  const unproven = fakeOpenRouter(verdict({ legitimate: false, concernQuote: 'Send a deposit first.' }))
  const kept = await review(job, listing, { fetcher: unproven.fetcher })
  assert.match(kept.review?.notes.at(-1) ?? '', /not confirmed/)
})

test('keeps labelled jobs and rejects unlabelled ones when OpenRouter is unavailable or unset', async () => {
  const labelled = { ...job, category: 'contract' as const }
  const offline = () => fakeOpenRouter(new Error('offline'), new Error('offline'), new Error('offline')).fetcher
  assert.equal(await review(labelled, listing, { fetcher: offline() }), labelled)
  await assert.rejects(review(job, listing, { needsEmployment: true, fetcher: offline() }), /unavailable/)
  delete process.env.OPENROUTER_API_KEY
  assert.equal(await review(labelled, listing), labelled)
  await assert.rejects(review(job, listing, { needsEmployment: true }), /could not be confirmed/)
})
