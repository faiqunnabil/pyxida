import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isNew } from '../src/opportunity'
import type { Opportunity } from '../src/opportunity'
import { deadlineCalendar, rssFeed } from '../src/server/syndication'

const item: Opportunity = {
  id: 'b'.repeat(24),
  category: 'competition',
  subtype: 'Competition',
  title: 'Capture <the> "Flag" & Win; Jakarta, 2027',
  organization: 'Example CTF',
  location: 'Online',
  region: 'international',
  openToIndonesia: false,
  entryLevel: false,
  featured: false,
  field: null,
  workMode: null,
  description:
    'A jeopardy contest for students across Southeast Asia with prizes for the top teams and a beginner track.',
  deadline: '2026-12-20T16:59:59.000Z',
  verifiedAt: '2026-12-08T00:00:00.000Z',
  listingUrl: 'https://ctf.example.org/1',
  applicationUrl: 'https://ctf.example.org/1/register',
  evidence: [],
  review: null,
  firstSeenAt: '2026-12-07T10:00:00.000Z',
}
const undated = { ...item, id: 'c'.repeat(24), deadline: null, firstSeenAt: null }

test('publishes escaped RSS items newest first with absolute links', () => {
  const feed = rssFeed([undated, item], 'https://pyxida.example', 'competition')
  assert.match(feed, /<title>Competitions \| Pyxida<\/title>/)
  assert.match(feed, /<title>Capture &lt;the&gt; &quot;Flag&quot; &amp; Win; Jakarta, 2027<\/title>/)
  assert.match(feed, /<guid isPermaLink="true">https:\/\/pyxida\.example\/opportunity\/b{24}<\/guid>/)
  assert.match(feed, /<pubDate>Mon, 07 Dec 2026 10:00:00 GMT<\/pubDate>/)
  assert.match(feed, /Deadline 20 Dec 2026, 23:59 Jakarta time/)
  assert.ok(feed.indexOf('c'.repeat(24)) > feed.indexOf('b'.repeat(24)))
})

test('writes an RFC 5545 calendar with escaped, folded deadline events', () => {
  const calendar = deadlineCalendar([undated, item], 'https://pyxida.example', 'Pyxida deadlines')
  const lines = calendar.split('\r\n')
  assert.ok(calendar.endsWith('\r\n'))
  assert.equal(lines.filter((line) => line === 'BEGIN:VEVENT').length, 1)
  assert.ok(lines.every((line) => Buffer.byteLength(line) <= 75))
  assert.ok(lines.includes('DTEND:20261220T165959Z'))
  assert.ok(lines.includes('TRIGGER:-P1D'))
  const unfolded = calendar.replace(/\r\n /g, '')
  assert.match(unfolded, /SUMMARY:Deadline: Capture <the> "Flag" & Win\\; Jakarta\\, 2027 \(Example CTF\)/)
})

test('marks listings first seen within 48 hours as new', () => {
  const now = Date.parse('2026-12-08T12:00:00.000Z')
  assert.equal(isNew(item, now), true)
  assert.equal(isNew({ firstSeenAt: '2026-12-06T11:59:00.000Z' }, now), false)
  assert.equal(isNew(undated, now), false)
})
