import { categoryInfo } from '../opportunity'
import type { Category, Opportunity } from '../opportunity'
import { nextOpenings } from '../programmes'
import type { SeasonalProgramme } from '../programmes'

const jakarta = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Jakarta' })
const xmlEntities: Record<string, string> = { '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }
const xml = (value: string) => value.replace(/[<>&'"]/g, (character) => xmlEntities[character])

const newestFirst = (left: Opportunity, right: Opportunity) =>
  (right.firstSeenAt ?? '').localeCompare(left.firstSeenAt ?? '')

function summary(item: Opportunity) {
  return [
    item.organization,
    item.location,
    item.deadline ? `Deadline ${jakarta.format(new Date(item.deadline))} Jakarta time` : 'No deadline listed',
    item.description,
  ]
    .filter(Boolean)
    .join(' · ')
}

export function rssFeed(items: Opportunity[], origin: string, category?: Category) {
  const name = category ? `${categoryInfo[category].name} | Pyxida` : 'Pyxida | Verified Opportunities'
  const entries = [...items]
    .sort(newestFirst)
    .slice(0, 100)
    .map((item) => {
      const link = `${origin}/opportunity/${item.id}`
      return [
        '<item>',
        `<title>${xml(item.title)}</title>`,
        `<link>${link}</link>`,
        `<guid isPermaLink="true">${link}</guid>`,
        `<pubDate>${new Date(item.firstSeenAt ?? item.verifiedAt).toUTCString()}</pubDate>`,
        `<category>${xml(item.subtype)}</category>`,
        `<description>${xml(summary(item))}</description>`,
        '</item>',
      ].join('')
    })
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0"><channel>',
    `<title>${xml(name)}</title>`,
    `<link>${origin}/</link>`,
    `<description>${xml(category ? categoryInfo[category].blurb : 'Verified tech jobs, events, and study programs in Indonesia and abroad.')}</description>`,
    '<language>en</language>',
    ...entries,
    '</channel></rss>',
  ].join('\n')
}

const icsText = (value: string) => value.replace(/[\\;,]/g, (character) => `\\${character}`).replace(/\r?\n/g, '\\n')
const icsTime = (value: string | number) =>
  new Date(value)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '')

function fold(line: string) {
  const parts: string[] = []
  let current = ''
  for (const character of line) {
    if (Buffer.byteLength(current + character) > (parts.length ? 74 : 75)) {
      parts.push(current)
      current = ''
    }
    current += character
  }
  return [...parts, current].join('\r\n ')
}

export function deadlineCalendar(items: Opportunity[], origin: string, name: string) {
  const events = items
    .filter((item): item is Opportunity & { deadline: string } => item.deadline !== null)
    .sort((left, right) => left.deadline.localeCompare(right.deadline))
    .flatMap((item) => [
      'BEGIN:VEVENT',
      `UID:${item.id}@pyxida`,
      `DTSTAMP:${icsTime(item.verifiedAt)}`,
      `DTSTART:${icsTime(Date.parse(item.deadline) - 30 * 60_000)}`,
      `DTEND:${icsTime(item.deadline)}`,
      `SUMMARY:${icsText(`Deadline: ${item.title} (${item.organization})`)}`,
      `URL:${origin}/opportunity/${item.id}`,
      `DESCRIPTION:${icsText(`${summary(item)}\n${origin}/opportunity/${item.id}`)}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      'TRIGGER:-P1D',
      `DESCRIPTION:${icsText(`${item.title} closes tomorrow`)}`,
      'END:VALARM',
      'END:VEVENT',
    ])
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Pyxida//Opportunity deadlines//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${icsText(name)}`,
    ...events,
    'END:VCALENDAR',
  ]
    .map(fold)
    .join('\r\n')
    .concat('\r\n')
}

const icsDay = (date: string) => date.replaceAll('-', '')

/** All-day reminders on the day each programme round is expected to open, alerting a week before. */
export function programmeCalendar(programmes: SeasonalProgramme[], origin: string, now = new Date()) {
  const events = programmes.flatMap((programme) =>
    nextOpenings(programme, now).flatMap(({ round, date }) => {
      const next = new Date(Date.parse(date) + 86_400_000).toISOString().slice(0, 10)
      const past = programme.openings
        .filter((opening) => opening.opened)
        .map((opening) => `${opening.round}: opened ${opening.opened}`)
        .join('; ')
      return [
        'BEGIN:VEVENT',
        `UID:${programme.slug}-${round.toLowerCase().replaceAll(' ', '-')}-${date.slice(0, 4)}@pyxida`,
        `DTSTAMP:${icsTime(now.getTime())}`,
        `DTSTART;VALUE=DATE:${icsDay(date)}`,
        `DTEND;VALUE=DATE:${icsDay(next)}`,
        `SUMMARY:${icsText(`Expected: ${programme.name} ${round.toLowerCase()} opens`)}`,
        `URL:${programme.officialUrl}`,
        `DESCRIPTION:${icsText(`An estimate from previous rounds (${past}). Confirm the dates on ${programme.officialUrl}\n${origin}/upcoming`)}`,
        'BEGIN:VALARM',
        'ACTION:DISPLAY',
        'TRIGGER:-P7D',
        `DESCRIPTION:${icsText(`${programme.name} usually opens in a week`)}`,
        'END:VALARM',
        'END:VEVENT',
      ]
    }),
  )
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Pyxida//Programme reminders//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Pyxida programme reminders',
    ...events,
    'END:VCALENDAR',
  ]
    .map(fold)
    .join('\r\n')
    .concat('\r\n')
}
