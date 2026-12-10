import assert from 'node:assert/strict'
import { afterEach, beforeEach, test } from 'node:test'
import { z } from 'zod'
import { chat, defaultFallbackModels, defaultModel, LlmError, structured } from '../src/server/llm'
import type { LlmCache, LlmFetch } from '../src/server/llm'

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

function memoryCache(): LlmCache & { size(): number } {
  const values = new Map<string, unknown>()
  return {
    get: async (key) => values.get(key),
    set: async (key, value) => void values.set(key, value),
    size: () => values.size,
  }
}

beforeEach(() => {
  process.env.OPENROUTER_API_KEY = 'test-key'
  delete process.env.OPENROUTER_MODEL
  delete process.env.OPENROUTER_FALLBACK_MODELS
})
afterEach(() => {
  delete process.env.OPENROUTER_API_KEY
})

const answer = z.object({ city: z.string() })

test('requests strict JSON output, retries rate limits, and caches the validated answer', async () => {
  const { fetcher, calls } = fakeOpenRouter(
    new Response('', { status: 429 }),
    completion('```json\n{"city":"Bandung"}\n```'),
  )
  const cache = memoryCache()
  const ask = () =>
    structured({ name: 'city', schema: answer, messages: [{ role: 'user', content: 'Where?' }], cache, fetcher })
  assert.deepEqual(await ask(), { city: 'Bandung' })
  assert.deepEqual(await ask(), { city: 'Bandung' })
  assert.equal(calls.length, 2)
  assert.equal(cache.size(), 1)
  assert.equal(calls[1].url, 'https://openrouter.ai/api/v1/chat/completions')
  assert.equal(calls[1].headers.get('authorization'), 'Bearer test-key')
  assert.deepEqual(calls[1].body.models, [defaultModel, ...defaultFallbackModels])
  assert.deepEqual(calls[1].body.provider, { require_parameters: true })
  assert.deepEqual((calls[1].body.response_format as { type: string }).type, 'json_schema')
})

test('fails fast on client errors and rejects output outside the schema', async () => {
  const messages = [{ role: 'user' as const, content: 'Where?' }]
  const denied = fakeOpenRouter(new Response('', { status: 401 }))
  await assert.rejects(structured({ name: 'city', schema: answer, messages, fetcher: denied.fetcher }), /HTTP 401/)
  assert.equal(denied.calls.length, 1)
  const wrong = fakeOpenRouter(completion('{"town":"Bandung"}'))
  await assert.rejects(structured({ name: 'city', schema: answer, messages, fetcher: wrong.fetcher }), LlmError)
})

test('falls back only to free models other than the primary one', async () => {
  process.env.OPENROUTER_MODEL = 'vendor/primary:free'
  process.env.OPENROUTER_FALLBACK_MODELS =
    ' vendor/backup:free, vendor/paid-model ,vendor/primary:free,,other/backup:free '
  const { fetcher, calls } = fakeOpenRouter(completion('Hi'))
  await chat({ messages: [{ role: 'user', content: 'Hi' }] }, fetcher)
  assert.deepEqual(calls[0].body.models, ['vendor/primary:free', 'vendor/backup:free', 'other/backup:free'])
})

test('stops calling a free model once its daily quota is spent', async () => {
  const messages = [{ role: 'user' as const, content: 'Where?' }]
  const spent = fakeOpenRouter(
    new Response('{"error":{"message":"Rate limit exceeded: free-models-per-day"}}', {
      status: 429,
      headers: { 'X-RateLimit-Reset': String(Date.now() + 60_000) },
    }),
  )
  await assert.rejects(structured({ name: 'city', schema: answer, messages, fetcher: spent.fetcher }), /daily limit/)
  await assert.rejects(structured({ name: 'town', schema: answer, messages, fetcher: spent.fetcher }), /daily limit/)
  assert.equal(spent.calls.length, 1)
})
