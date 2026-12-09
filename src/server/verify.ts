import { createHash } from 'node:crypto'
import { load } from 'cheerio'
import { evidenceLabel, isJobCategory } from '../opportunity'
import type { Category, Field, Opportunity, Region, WorkMode } from '../opportunity'
import { entryLevel, remoteOpenToIndonesia } from './classification'
import { allowedUrl, CrawlError } from './http'
import { excerpt, normalized, words } from './text'
import type { Crawler, Page, UrlRule } from './http'

export type Proof = {
  title: string
  text: string
  application: string
  deadline: string | null
  opensAt?: string
  status: 'published-by-recruiter' | 'dated-call'
  statusUrl?: string
}

export type Candidate = {
  key: string
  title: string
  organization: string
  category: Category
  subtype: string
  location: string
  region: Region
  featured: boolean
  field: Field | null
  workMode: WorkMode | null
  description: string
  discoveryUrl: string
  listingUrl: string
  listingRules: UrlRule[]
  applicationRules: UrlRule[]
  inspect(page: Page, crawler: Crawler): Promise<Proof> | Proof
  applicationMatches?(page: Page, listing: Page): boolean
  needsEmployment?: boolean
}

export { normalized, words } from './text'
export const isInternship = (value: string) =>
  /\b(intern(?:ship|ships)?|student trainee|magang|praktek kerja|praktik kerja)\b/i.test(value)
const closed =
  /\b(?:applications? (?:are |is |now |already )?closed|(?:job|position|posting|form) (?:is )?no longer (?:available|accepting)|no longer accepting (?:applications|responses)|(?:registration|submissions?) (?:is |are |has )?(?:now )?closed|pendaftaran (?:telah |sudah )?ditutup|lamaran (?:telah |sudah )?ditutup|(?:event|conference) (?:has been |is )?cancel[el]+ed)\b/i
const suspect =
  /\b(?:pay (?:a |the )?(?:recruitment|interview|job application|processing) fee|transfer (?:the )?(?:fee|payment) to (?:a )?personal account|bayar biaya (?:rekrutmen|wawancara)|biaya (?:rekrutmen|wawancara) wajib|(?:pay|deposit) (?:via|using|in) (?:bitcoin|crypto|gift cards?))\b/i

export function htmlContent(page: Page) {
  const $ = load(page.body.replace(/<\/(?:p|h[1-6]|div|li|td|th|section|article|a)\s*>|<br\s*\/?\s*>/gi, '$& '))
  $('script, style, template, noscript, del, s, strike').remove()
  const content = $('main, [role=main], #content')
    .filter((_, element) => Boolean($(element).text().trim()))
    .first()
  const visible = content.length ? content : $('body')
  return {
    text: words(visible.prop('innerText') ?? ''),
    heading: words(visible.find('h1').first().text() || $('h1').first().text() || $('title').text()),
  }
}

export function links(page: Page, selector = 'a[href], ds-link[ds-href]') {
  const $ = load(page.body)
  return $(selector)
    .toArray()
    .flatMap((element) => {
      const href = $(element).attr('href') ?? $(element).attr('ds-href')
      try {
        return href
          ? [{ href: new URL(href, page.url).href, text: words($(element).attr('ds-text') ?? $(element).text()) }]
          : []
      } catch {
        return []
      }
    })
}

export function matchesTitle(expected: string, actual: string) {
  return ` ${normalized(actual)} `.includes(` ${normalized(expected)} `) && normalized(expected).length >= 8
}

export function jsonRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new CrawlError('unexpected JSON format')
  return value as Record<string, unknown>
}

export function field(record: Record<string, unknown>, name: string) {
  const value = record[name]
  return typeof value === 'string' ? words(value) : ''
}

export const opportunityId = (key: string) => createHash('sha256').update(key).digest('hex').slice(0, 24)

/**
 * Whether a listing verified earlier can be republished without fetching its pages again.
 * Each listing gets its own window of 6 to 12 hours, so re-checks spread across crawls and finish well inside the 24-hour expiry.
 */
export function recentlyVerified(item: Pick<Opportunity, 'id' | 'verifiedAt' | 'deadline'>, now = Date.now()) {
  const window = 6 * 3_600_000 + (Number.parseInt(item.id.slice(0, 6), 16) % 360) * 60_000
  return now - Date.parse(item.verifiedAt) < window && (!item.deadline || Date.parse(item.deadline) > now)
}

export async function verify(candidate: Candidate, crawler: Crawler, now = new Date()) {
  return (await verifyCandidate(candidate, crawler, now)).opportunity
}

export async function verifyCandidate(
  candidate: Candidate,
  crawler: Crawler,
  now = new Date(),
): Promise<{ opportunity: Opportunity; text: string }> {
  if ((isJobCategory(candidate.category) || candidate.category === 'conference') && !candidate.field)
    throw new CrawlError('outside the supported fields')
  const listing = await crawler.get(candidate.listingUrl, candidate.listingRules)
  const proof = await candidate.inspect(listing, crawler)
  if (!matchesTitle(candidate.title, proof.title) || proof.text.length < 100 || !candidate.location)
    throw new CrawlError('listing identity or location did not match')
  if (closed.test(proof.text) || suspect.test(proof.text))
    throw new CrawlError('listing is closed or contains a fraud warning sign')
  if (proof.status === 'dated-call' && !proof.deadline) throw new CrawlError('deadline could not be confirmed')
  if (
    proof.opensAt &&
    (!Number.isFinite(Date.parse(proof.opensAt)) ||
      Date.parse(proof.opensAt) > +now ||
      (proof.deadline && Date.parse(proof.opensAt) >= Date.parse(proof.deadline)))
  )
    throw new CrawlError('registration has not opened or the opening date is invalid')
  if (proof.deadline && (!Number.isFinite(Date.parse(proof.deadline)) || Date.parse(proof.deadline) <= +now))
    throw new CrawlError('deadline has passed or is invalid')
  if (new URL(candidate.discoveryUrl).href === listing.url.href)
    throw new CrawlError('directory and listing must be different pages')

  const application = allowedUrl(proof.application, candidate.applicationRules, listing.url)
  if (!application || application.href === listing.url.href)
    throw new CrawlError('application path could not be confirmed')
  const destination = await crawler.get(application.href, candidate.applicationRules)
  const applicationContent = htmlContent(destination)
  if (
    destination.url.href === listing.url.href ||
    closed.test(applicationContent.text) ||
    suspect.test(applicationContent.text) ||
    !(
      candidate.applicationMatches?.(destination, listing) ??
      (applicationContent.text.length >= 40 && matchesTitle(candidate.title, applicationContent.text))
    )
  ) {
    throw new CrawlError('application page did not match or is closed')
  }

  const opportunity: Opportunity = {
    id: opportunityId(candidate.key),
    title: candidate.title,
    organization: candidate.organization,
    category: candidate.category,
    subtype: candidate.subtype,
    location: candidate.location,
    region: candidate.region,
    featured: candidate.featured,
    field: candidate.field,
    workMode: candidate.workMode,
    openToIndonesia:
      candidate.region === 'indonesia' ||
      (candidate.workMode === 'remote' && remoteOpenToIndonesia(candidate.location, proof.text)),
    entryLevel: entryLevel(candidate.category, candidate.title, proof.text),
    description: candidate.description || excerpt(proof.text),
    deadline: proof.deadline,
    verifiedAt: now.toISOString(),
    listingUrl: listing.url.href,
    applicationUrl: application.href,
    evidence: [
      { kind: 'discovery', label: evidenceLabel('discovery', false), url: candidate.discoveryUrl },
      { kind: 'listing', label: evidenceLabel('listing', false), url: listing.url.href },
      { kind: 'application', label: evidenceLabel('application', false), url: application.href },
      {
        kind: 'status',
        label: evidenceLabel('status', proof.deadline !== null),
        url: proof.statusUrl ?? listing.url.href,
      },
    ],
    review: null,
    firstSeenAt: null,
  }
  return { opportunity, text: proof.text }
}
