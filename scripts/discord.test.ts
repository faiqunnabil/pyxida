import assert from 'node:assert/strict'
import { test } from 'node:test'
import { discordConfig, newListingMessages, postDiscord, sourceAlert, sourceChanges } from '../src/server/discord'
import type { Opportunity } from '../src/opportunity'

const hook = 'https://discord.com/api/webhooks/123456/abc-DEF_9'

const listing = (index: number): Opportunity => ({
  id: String(index).padStart(24, '0'),
  category: 'full-time',
  subtype: 'Full-time job',
  title: `Backend Engineer @everyone ${index}`,
  organization: 'Globex',
  location: 'Jakarta, Indonesia',
  region: 'indonesia',
  featured: false,
  field: 'software',
  workMode: 'hybrid',
  openToIndonesia: true,
  entryLevel: false,
  description: 'Build payment services.',
  deadline: '2027-01-31T16:59:59.000Z',
  verifiedAt: '2026-12-10T00:00:00.000Z',
  listingUrl: 'https://globex.example/jobs/1',
  applicationUrl: 'https://globex.example/jobs/1/apply',
  evidence: [],
  review: null,
  firstSeenAt: '2026-12-10T00:00:00.000Z',
})

test('reads only real Discord webhooks and a bare site origin from the environment', () => {
  assert.deepEqual(discordConfig({ DISCORD_WEBHOOK_URL: ` ${hook} `, PUBLIC_URL: 'https://pyxida.example/' }), {
    listings: hook,
    alerts: hook,
    origin: 'https://pyxida.example',
    invalid: [],
  })
  const config = discordConfig({
    DISCORD_WEBHOOK_URL: 'https://evil.example/api/webhooks/1/x',
    DISCORD_ALERT_WEBHOOK_URL: 'http://discord.com/api/webhooks/1/x',
    PUBLIC_URL: 'javascript:alert(1)',
  })
  assert.deepEqual(config, {
    listings: undefined,
    alerts: undefined,
    origin: undefined,
    invalid: ['DISCORD_WEBHOOK_URL', 'DISCORD_ALERT_WEBHOOK_URL'],
  })
  assert.equal(discordConfig({}).listings, undefined)
  assert.equal(discordConfig({ PUBLIC_URL: 'https://example.com/pyxida/' }).origin, 'https://example.com/pyxida')
  assert.equal(discordConfig({ PUBLIC_URL: 'https://example.com/?x=1' }).origin, undefined)
})

test('announces new listings ten to a message, links them on the site, and never pings anyone', () => {
  const messages = newListingMessages(
    Array.from({ length: 34 }, (_, index) => listing(index)),
    'https://pyxida.example',
  )
  assert.deepEqual(
    messages.map((message) => message.embeds?.length ?? 0),
    [10, 10, 10, 0],
  )
  assert.equal(messages[0].content, '**34 new listings**')
  assert.equal(messages[3].content, '…and 4 more at https://pyxida.example')
  assert.ok(messages.every((message) => message.allowed_mentions.parse.length === 0))
  const [embed] = messages[0].embeds ?? []
  assert.equal(embed.url, `https://pyxida.example/opportunity/${'0'.repeat(24)}`)
  assert.match(embed.description, /^Globex · Jakarta, Indonesia\nDeadline <t:1801414799:D>\nBuild payment services\.$/)
  assert.equal(embed.footer.text, 'Full-time job · Software Engineering')
  assert.equal(newListingMessages([listing(1)])[0].embeds?.[0].url, 'https://globex.example/jobs/1')
  assert.deepEqual(newListingMessages([]), [])
})

test('alerts once when a working source fails twice, and once when it works again', () => {
  const ok = (source: string) => ({ source, status: 'ok' as const })
  const down = (source: string) => ({ source, status: 'unavailable' as const, error: 'timeout' })
  const changes = sourceChanges(
    [ok('a'), ok('b'), down('c'), ok('d')],
    [down('a'), ok('b'), down('c'), down('d')],
    [down('a'), down('b'), ok('c'), down('d')],
  )
  assert.deepEqual(
    changes.broken.map((run) => run.source),
    ['a', 'd'],
  )
  assert.deepEqual(
    changes.recovered.map((run) => run.source),
    ['c'],
  )
  const recovered = sourceChanges([down('c')], [down('c')], [ok('c')])
  assert.deepEqual(
    recovered.recovered.map((run) => run.source),
    ['c'],
  )
  assert.equal(sourceAlert({ broken: [], recovered: [] }), null)
  const alert = sourceAlert({ broken: changes.broken, recovered: recovered.recovered })
  assert.equal(
    alert?.content,
    '**2 sources failed two crawls in a row**\n- a: timeout\n- d: timeout\n\n**Working again**\n- c',
  )
  const many = sourceAlert({ broken: Array.from({ length: 25 }, (_, index) => down(`s${index}`)), recovered: [] })
  assert.match(many?.content ?? '', /- and 5 more$/)
})

test('waits once when Discord rate limits and reports failures without the webhook address', async () => {
  const calls: number[] = []
  const answers = [new Response('{"retry_after":0.01}', { status: 429 }), new Response(null, { status: 204 })]
  await postDiscord(hook, { content: 'hi', allowed_mentions: { parse: [] } }, async () => {
    calls.push(Date.now())
    return answers.shift() as Response
  })
  assert.equal(calls.length, 2)
  await assert.rejects(
    postDiscord(
      hook,
      { content: 'hi', allowed_mentions: { parse: [] } },
      async () => new Response(null, { status: 404 }),
    ),
    (error: Error) => error.message === 'Discord webhook answered 404' && !error.message.includes('webhooks'),
  )
})
