import assert from 'node:assert/strict'
import { test } from 'node:test'
import { nextOpenings, seasonalProgrammes } from '../src/programmes'
import type { SeasonalProgramme } from '../src/programmes'
import { programmeCalendar } from '../src/server/syndication'

const programme = (slug: string) => seasonalProgrammes.find((entry) => entry.slug === slug) as SeasonalProgramme

test('expected openings roll over to next year once the usual day has passed in Jakarta', () => {
  assert.deepEqual(nextOpenings(programme('lpdp'), new Date('2026-12-09T03:00:00Z')), [
    { round: 'Batch 1', date: '2027-01-17' },
    { round: 'Batch 2', date: '2027-06-30' },
  ])
  assert.deepEqual(nextOpenings(programme('lpdp'), new Date('2027-03-01T00:00:00Z')), [
    { round: 'Batch 2', date: '2027-06-30' },
    { round: 'Batch 1', date: '2028-01-17' },
  ])
  assert.deepEqual(nextOpenings(programme('beasiswa-indonesia-bangkit'), new Date('2027-03-31T17:30:00Z')), [
    { round: 'Registration', date: '2027-04-01' },
  ])
  assert.deepEqual(nextOpenings(programme('maganghub')), [])
})

test('every programme cites a source for each past round, and rounds close after they open', () => {
  for (const entry of seasonalProgrammes) {
    assert.ok(entry.openings.length, entry.slug)
    for (const opening of entry.openings) {
      assert.match(opening.source, /^https:\/\//)
      assert.ok(!opening.opened || opening.opened < opening.closed, `${entry.slug} ${opening.round}`)
    }
  }
})

test('programme reminders are all-day events with a week of warning and no undated programmes', () => {
  const calendar = programmeCalendar(seasonalProgrammes, 'https://pyxida.test', new Date('2026-12-09T03:00:00Z'))
  assert.ok(calendar.startsWith('BEGIN:VCALENDAR\r\n') && calendar.endsWith('END:VCALENDAR\r\n'))
  assert.equal(calendar.match(/BEGIN:VEVENT/g)?.length, 4)
  assert.match(calendar, /UID:lpdp-batch-1-2027@pyxida\r\n/)
  assert.match(calendar, /DTSTART;VALUE=DATE:20270117\r\nDTEND;VALUE=DATE:20270118\r\n/)
  assert.match(calendar, /SUMMARY:Expected: LPDP scholarship batch 2 opens\r\n/)
  assert.equal(calendar.match(/TRIGGER:-P7D/g)?.length, 4)
  assert.doesNotMatch(calendar, /MagangHub/)
  assert.ok(calendar.split('\r\n').every((line) => Buffer.byteLength(line) <= 75))
})
