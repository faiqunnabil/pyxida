import { createHash } from 'node:crypto'
import { z } from 'zod'

export type ToolCall = {
  id: string
  type: 'function'
  function: { name: string; arguments: string }
  extra_content?: unknown
}
export type Message =
  | { role: 'system' | 'user'; content: string }
  | { role: 'assistant'; content: string | null; tool_calls?: ToolCall[] }
  | { role: 'tool'; content: string; tool_call_id: string }
export type Tool = { type: 'function'; function: { name: string; description: string; parameters: object } }
export type LlmCache = { get(key: string): Promise<unknown>; set(key: string, value: unknown): Promise<void> }
export type LlmFetch = (url: string, init: RequestInit) => Promise<Response>

type Request = {
  messages: Message[]
  tools?: Tool[]
  tool_choice?: 'auto' | 'none'
  response_format?: object
  max_tokens?: number
}

export const defaultModel = 'gemini-3.5-flash-lite'
const endpoint = 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions'
const maxConcurrent = 4
const freeRequestsPerMinute = 10

export class LlmError extends Error {}

export function llmConfig() {
  const key = process.env.GEMINI_API_KEY?.trim()
  const model = process.env.GEMINI_MODEL?.trim() || defaultModel
  return key ? { key, model, free: process.env.GEMINI_FREE_TIER?.trim() !== 'false' } : undefined
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const freeStarts: number[] = []
async function freeSlot() {
  const now = Date.now()
  while (freeStarts.length && freeStarts[0] <= now - 60_000) freeStarts.shift()
  const at = Math.max(now, (freeStarts.at(-freeRequestsPerMinute) ?? -Infinity) + 60_000)
  freeStarts.push(at)
  if (at > now) await sleep(at - now)
}

let freeQuotaResetsAt = 0
const pacificClock = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Los_Angeles',
  hourCycle: 'h23',
  hour: 'numeric',
  minute: 'numeric',
  second: 'numeric',
})
// Gemini daily quotas reset at midnight Pacific time.
export function nextPacificMidnight(now = Date.now()) {
  const part = (type: string) => Number(pacificClock.formatToParts(now).find((p) => p.type === type)?.value)
  return now - ((part('hour') * 60 + part('minute')) * 60 + part('second')) * 1_000 + 86_400_000
}

let active = 0
const waiting: Array<() => void> = []
async function limited<T>(task: () => Promise<T>) {
  if (active >= maxConcurrent) await new Promise<void>((resolve) => waiting.push(resolve))
  active++
  try {
    return await task()
  } finally {
    active--
    waiting.shift()?.()
  }
}

const reply = z.object({
  model: z.string().default(''),
  choices: z
    .array(
      z.object({
        message: z.object({
          content: z.string().nullable().default(null),
          tool_calls: z
            .array(
              z.object({
                id: z.string(),
                type: z.literal('function').default('function'),
                function: z.object({ name: z.string(), arguments: z.string() }),
                // Gemini rejects the next turn unless its thought signature is sent back.
                extra_content: z.unknown().optional(),
              }),
            )
            .optional(),
        }),
      }),
    )
    .min(1),
})

export async function chat(request: Request, fetcher: LlmFetch = fetch) {
  const config = llmConfig()
  if (!config) throw new LlmError('Gemini is not configured')
  return limited(async () => {
    let failure = new LlmError('Gemini request failed')
    for (let attempt = 0; attempt < 3; attempt++) {
      if (attempt) await sleep(1_000 * 2 ** (attempt - 1))
      if (Date.now() < freeQuotaResetsAt) throw new LlmError('Gemini daily limit reached')
      if (config.free) await freeSlot()
      let response: Response
      try {
        response = await fetcher(endpoint, {
          method: 'POST',
          headers: { Authorization: `Bearer ${config.key}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ model: config.model, max_tokens: 4_000, reasoning_effort: 'low', ...request }),
          signal: AbortSignal.timeout(90_000),
        })
      } catch (error) {
        failure = new LlmError(`Gemini request failed: ${error instanceof Error ? error.message : error}`)
        continue
      }
      if (response.ok) {
        const parsed = reply.safeParse(await response.json().catch(() => undefined))
        if (!parsed.success) throw new LlmError('Gemini returned an unexpected response')
        return { message: parsed.data.choices[0].message, model: parsed.data.model || config.model }
      }
      const body = await response.text().catch(() => '')
      // Failed calls still count toward the daily quota, so stop calling until it resets.
      if (response.status === 429 && /PerDay/i.test(body)) {
        freeQuotaResetsAt = nextPacificMidnight()
        throw new LlmError('Gemini daily limit reached')
      }
      failure = new LlmError(`Gemini HTTP ${response.status}`)
      if (response.status !== 429 && response.status < 500) break
    }
    throw failure
  })
}

export function jsonFrom(content: string) {
  const fenced = content.match(/```(?:json)?\s*([\s\S]*?)```/)
  return JSON.parse(fenced ? fenced[1] : content) as unknown
}

export async function structured<T extends z.ZodType>(options: {
  name: string
  schema: T
  messages: Message[]
  cache?: LlmCache
  fetcher?: LlmFetch
}): Promise<z.infer<T>> {
  const model = llmConfig()?.model ?? defaultModel
  const jsonSchema = z.toJSONSchema(options.schema, { target: 'draft-7' })
  const key = createHash('sha256')
    .update(JSON.stringify([model, options.name, jsonSchema, options.messages]))
    .digest('hex')
  const cached = await options.cache?.get(key)
  if (cached !== undefined) {
    const parsed = options.schema.safeParse(cached)
    if (parsed.success) return parsed.data
  }
  const { message } = await chat(
    {
      messages: options.messages,
      response_format: { type: 'json_schema', json_schema: { name: options.name, strict: true, schema: jsonSchema } },
    },
    options.fetcher,
  )
  let value: unknown
  try {
    value = jsonFrom(message.content ?? '')
  } catch {
    throw new LlmError('model output was not valid JSON')
  }
  const parsed = options.schema.safeParse(value)
  if (!parsed.success) throw new LlmError('model output did not match the schema')
  await options.cache?.set(key, parsed.data)
  return parsed.data
}

export function clip(text: string, limit = 12_000) {
  return text.length > limit ? `${text.slice(0, limit)} …` : text
}
