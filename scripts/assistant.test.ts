import assert from 'node:assert/strict'
import { afterEach, beforeEach, test } from 'node:test'
import { assistantInput } from '../src/assistant-input'
import type { Opportunity } from '../src/opportunity'
import { answerQuestion, searchCatalog } from '../src/server/assistant'
import type { LlmFetch } from '../src/server/llm'

const base: Opportunity = {
  id: 'a'.repeat(24),
  category: 'internship',
  subtype: 'Internship',
  title: 'Backend Engineering Intern',
  organization: 'Example',
  location: 'Jakarta, Indonesia',
  region: 'indonesia',
  openToIndonesia: true,
  entryLevel: false,
  featured: false,
  field: 'software',
  workMode: 'remote',
  description: 'Build payment APIs.',
  deadline: '2026-12-20T16:59:59.000Z',
  verifiedAt: '2026-12-08T00:00:00.000Z',
  listingUrl: 'https://jobs.example.org/1',
  applicationUrl: 'https://jobs.example.org/1/apply',
  evidence: [],
  review: null,
  firstSeenAt: null,
}
const items: Opportunity[] = [
  base,
  {
    ...base,
    id: 'b'.repeat(24),
    title: 'Network Engineer',
    category: 'full-time',
    field: 'networking',
    deadline: null,
  },
  {
    ...base,
    id: 'c'.repeat(24),
    title: 'Merit Scholarship',
    category: 'scholarship',
    field: null,
    deadline: '2027-06-01T00:00:00.000Z',
  },
]
const now = new Date('2026-12-08T00:00:00Z')
const filters = {
  query: '',
  category: 'any',
  field: 'any',
  workMode: 'any',
  region: 'any',
  deadlineWithinDays: 0,
  entryLevelOnly: false,
} as const

test('filters the catalogue by category, field, keywords, and deadline window', () => {
  assert.deepEqual(
    searchCatalog(items, { ...filters, category: 'internship' }, now).map((item) => item.id),
    [base.id],
  )
  assert.deepEqual(
    searchCatalog(items, { ...filters, query: 'network' }, now).map((item) => item.title),
    ['Network Engineer'],
  )
  assert.deepEqual(
    searchCatalog(items, { ...filters, deadlineWithinDays: 30 }, now).map((item) => item.title),
    ['Backend Engineering Intern'],
  )
  assert.equal(searchCatalog(items, { ...filters, field: 'iot' }, now).length, 0)
  assert.equal(searchCatalog(items, { ...filters, category: 'internship' }, now)[0].deadline, '2026-12-20 23:59 WIB')
})

test('accepts at most 16 turns that end with a user question', () => {
  assert.ok(assistantInput.safeParse({ messages: [{ role: 'user', content: 'Any scholarships?' }] }).success)
  assert.ok(!assistantInput.safeParse({ messages: [{ role: 'assistant', content: 'Hello' }] }).success)
  assert.ok(!assistantInput.safeParse({ messages: [{ role: 'user', content: 'x'.repeat(2_001) }] }).success)
  assert.ok(!assistantInput.safeParse({ messages: Array(17).fill({ role: 'user', content: 'Hi' }) }).success)
})

beforeEach(() => {
  process.env.GEMINI_API_KEY = 'test-key'
})
afterEach(() => {
  delete process.env.GEMINI_API_KEY
})

test('answers from tool results, passes the catalogue only through tools, and returns thought signatures', async () => {
  const bodies: Array<{ messages: Array<{ role: string; content: string; tool_calls?: unknown[] }> }> = []
  const signature = { google: { thought_signature: 'sig-1' } }
  const replies = [
    {
      content: null,
      tool_calls: [
        {
          id: 'call-1',
          type: 'function',
          function: { name: 'search_opportunities', arguments: JSON.stringify({ ...filters, category: 'internship' }) },
          extra_content: signature,
        },
      ],
    },
    { content: `Try [Backend Engineering Intern](/opportunity/${base.id}).` },
  ]
  const fetcher: LlmFetch = async (_url, init) => {
    bodies.push(JSON.parse(String(init.body)))
    return new Response(JSON.stringify({ choices: [{ message: replies.shift() }] }))
  }
  const result = await answerQuestion([{ role: 'user', content: 'Remote internships?' }], items, { fetcher, now })
  assert.deepEqual(result, { available: true, reply: `Try [Backend Engineering Intern](/opportunity/${base.id}).` })
  assert.equal(bodies.length, 2)
  const toolMessage = bodies[1].messages.find((message) => message.role === 'tool')
  assert.match(toolMessage?.content ?? '', /Backend Engineering Intern/)
  assert.doesNotMatch(toolMessage?.content ?? '', /Merit Scholarship/)
  const call = bodies[1].messages.find((message) => message.role === 'assistant')?.tool_calls?.[0]
  assert.deepEqual((call as { extra_content?: unknown }).extra_content, signature)
})

test('explains when the assistant is not configured', async () => {
  delete process.env.GEMINI_API_KEY
  assert.equal((await answerQuestion([{ role: 'user', content: 'Hi' }], items)).available, false)
})

test('forces an answer from gathered results on the last round', async () => {
  const bodies: Array<{ tool_choice: string }> = []
  const search = {
    content: null,
    tool_calls: [
      { id: 'call', type: 'function', function: { name: 'search_opportunities', arguments: JSON.stringify(filters) } },
    ],
  }
  const replies = [search, search, search, { content: 'Nothing remote is listed.' }]
  const fetcher: LlmFetch = async (_url, init) => {
    bodies.push(JSON.parse(String(init.body)))
    return new Response(JSON.stringify({ choices: [{ message: replies.shift() }] }))
  }
  const result = await answerQuestion([{ role: 'user', content: 'Remote internships?' }], items, { fetcher, now })
  assert.equal(result.reply, 'Nothing remote is listed.')
  assert.deepEqual(
    bodies.map((body) => body.tool_choice),
    ['auto', 'auto', 'auto', 'none'],
  )
})

test('stops calling the model once the daily call limit is spent', async () => {
  process.env.ASSISTANT_DAILY_CALLS = '1'
  try {
    const now = new Date('2030-01-01T10:00:00Z')
    let calls = 0
    const fetcher: LlmFetch = async () => {
      calls++
      return new Response(JSON.stringify({ choices: [{ message: { content: 'Here you go.' } }] }))
    }
    const ask = (day: Date) => answerQuestion([{ role: 'user', content: 'Hi' }], items, { fetcher, now: day })
    assert.equal((await ask(now)).reply, 'Here you go.')
    assert.match((await ask(now)).reply, /daily limit/)
    assert.equal(calls, 1)
    assert.equal((await ask(new Date('2030-01-02T00:00:01Z'))).reply, 'Here you go.')
  } finally {
    delete process.env.ASSISTANT_DAILY_CALLS
  }
})
