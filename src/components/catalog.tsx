import { Link, useRouter } from '@tanstack/react-router'
import { CalendarDays, ChevronDown, MapPin, Rss, Search, ShieldCheck, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import {
  categoryInfo,
  companySlug,
  fieldInfo,
  fields,
  isNew,
  regionInfo,
  workModeInfo,
  workModes,
} from '../opportunity'
import type { Category, Field, Listing, Region } from '../opportunity'
import { SaveButton } from './saved'
import { deadlineWindows, feedQuery, isFiltered, pageSize, type ListingSearch } from '../listing-search'
import type { ListingPage } from '../server/db'
import { sitePath } from '../site'
import { pick, translate, useLocale, useT } from '../i18n'
import type { Locale } from '../i18n'

export function dateLabel(value: string, withTime = false, locale: Locale = 'en') {
  return new Intl.DateTimeFormat(locale === 'id' ? 'id-ID' : 'en-GB', {
    dateStyle: 'medium',
    timeStyle: withTime ? 'short' : undefined,
    timeZone: 'Asia/Jakarta',
  }).format(new Date(value))
}

function Deadline({ item }: { item: Listing }) {
  const locale = useLocale()
  const t = (text: string) => translate(locale, text)
  return (
    <span className="deadline">
      <CalendarDays size={15} aria-hidden="true" />
      {item.deadline ? (
        <time dateTime={item.deadline}>
          {t('Deadline')} {dateLabel(item.deadline, false, locale)}
        </time>
      ) : (
        t('No deadline listed')
      )}
    </span>
  )
}

const closingDays = 3

function ClosingSoon({ deadline, now }: { deadline: string | null; now: number }) {
  if (!deadline) return null
  const days = Math.ceil((Date.parse(deadline) - now) / 86_400_000)
  if (days < 0 || days > closingDays) return null
  return (
    <span className="closing-badge">
      <ClosingLabel days={days} />
    </span>
  )
}

function ClosingLabel({ days }: { days: number }) {
  const locale = useLocale()
  return days <= 1
    ? translate(locale, 'Closes today')
    : pick(locale, `Closes in ${days} days`, `Tutup dalam ${days} hari`)
}

export function ResultItem({ item, now }: { item: Listing; now: number }) {
  const t = useT()
  return (
    <li>
      <span className="category-marker" aria-hidden="true">
        {item.organization
          .split(/\s+/)
          .slice(0, 2)
          .map((word) => word[0])
          .join('')
          .toUpperCase()}
      </span>
      <div className="result-copy">
        <p>
          <Link to="/company/$slug" params={{ slug: companySlug(item.organization) }}>
            {item.organization}
          </Link>{' '}
          <span>·</span> {t(item.subtype)}
          {item.field ? ` · ${t(fieldInfo[item.field])}` : ''}
        </p>
        <h3>
          <Link to="/opportunity/$id" params={{ id: item.id }}>
            {item.title}
          </Link>
          {isNew(item, now) && <span className="new-badge">{t('New')}</span>}
          <ClosingSoon deadline={item.deadline} now={now} />
        </h3>
      </div>
      <div className="result-meta">
        <span>
          <MapPin size={15} aria-hidden="true" />
          {item.location}
          {item.workMode ? ` · ${t(workModeInfo[item.workMode].name)}` : ''}
        </span>
        <Deadline item={item} />
      </div>
      <SaveButton id={item.id} title={item.title} compact />
    </li>
  )
}

function Featured({ items, category }: { items: Listing[]; category?: Category }) {
  const t = useT()
  const featured = items.filter((item) => item.featured)
  const distinct = featured.filter(
    (item, index) =>
      featured.findIndex((entry) =>
        category ? entry.organization === item.organization : entry.category === item.category,
      ) === index,
  )
  const highlighted = [...distinct, ...featured.filter((item) => !distinct.includes(item))].slice(0, 3)
  return (
    <section className="featured-section" aria-labelledby="featured">
      <div className="section-heading">
        <h2 id="featured">{t(category ? categoryInfo[category].group : 'Featured opportunities')}</h2>
      </div>
      {highlighted.length ? (
        <div className="featured-grid">
          {highlighted.map((item) => (
            <article className="feature" key={item.id}>
              <p className="feature-org">{item.organization}</p>
              <h3>
                <Link to="/opportunity/$id" params={{ id: item.id }}>
                  {item.title}
                </Link>
              </h3>
              <div className="feature-meta">
                <span>
                  <MapPin size={15} aria-hidden="true" />
                  {item.location}
                  {item.workMode ? ` · ${t(workModeInfo[item.workMode].name)}` : ''}
                </span>
                <Deadline item={item} />
              </div>
            </article>
          ))}
        </div>
      ) : (
        <p className="featured-empty">{t('No featured listings in this view.')}</p>
      )}
    </section>
  )
}

export function CatalogScreen({
  page,
  search,
  onSearch,
  category,
}: {
  page: ListingPage
  search: ListingSearch
  onSearch: (search: ListingSearch) => void
  category?: Category
}) {
  const [query, setQuery] = useState(search.q ?? '')
  const [now] = useState(() => Date.now())
  const searchInput = useRef<HTMLInputElement>(null)
  const results = useRef<HTMLUListElement>(null)
  const router = useRouter()
  const locale = useLocale()
  const t = (text: string) => translate(locale, text)
  const limit = search.limit ?? pageSize
  const showWorkModes = category === 'internship' || category === 'full-time' || category === 'contract'
  const hasFilters = Boolean(search.q || search.region || search.field || search.mode || search.due)
  const latest = useRef(search)
  const go = (next: ListingSearch) => {
    latest.current = next
    onSearch(next)
  }
  const update = (patch: Partial<ListingSearch>) =>
    go({ ...latest.current, q: query.trim() || undefined, limit: undefined, ...patch })

  useEffect(() => {
    latest.current = search
  }, [search])

  useEffect(() => {
    const q = query.trim() || undefined
    if (q === latest.current.q) return
    const timer = setTimeout(() => {
      latest.current = { ...latest.current, q, limit: undefined }
      onSearch(latest.current)
    }, 250)
    return () => clearTimeout(timer)
  }, [query, onSearch])

  useEffect(() => {
    if (limit > pageSize) results.current?.children[limit - pageSize]?.querySelector<HTMLAnchorElement>('a')?.focus()
  }, [limit])

  function clearFilters() {
    setQuery('')
    go({ sort: latest.current.sort })
    searchInput.current?.focus()
  }

  return (
    <main id="main" tabIndex={-1}>
      <div className="wrap">
        <section className={`hero ${category ? 'hero-category' : ''}`} aria-labelledby="page-title">
          <div className="hero-copy">
            <h1 id="page-title">
              {category ? (
                t(categoryInfo[category].name)
              ) : locale === 'id' ? (
                <>
                  Temukan <em>peluang</em> berikutnya.
                </>
              ) : (
                <>
                  Find your next <em>opportunity.</em>
                </>
              )}
            </h1>
            <p>
              {t(
                category
                  ? categoryInfo[category].blurb
                  : 'Verified tech jobs, events, and study programs in Indonesia and abroad.',
              )}
            </p>
          </div>
          <div className="hero-side" aria-hidden="true">
            <div className="orbit">
              <div className="orbit-disc">
                <i />
                <i />
                <i />
                <i />
              </div>
            </div>
          </div>
        </section>

        <div className="status-strip">
          <ShieldCheck size={18} aria-hidden="true" />
          {page.lastRun ? (
            <span>
              {t('Last checked')}{' '}
              <time dateTime={new Date(page.lastRun).toISOString()}>{dateLabel(page.lastRun, true, locale)}</time>{' '}
              {t('Jakarta time')}
            </span>
          ) : (
            <span>{t('Verification status')}</span>
          )}
          <Link to="/verification">{t('Sources and checks')}</Link>
        </div>
        <p className="subscribe">
          <Rss size={15} aria-hidden="true" />
          {isFiltered(search)
            ? t('Follow this search')
            : `${t('Follow')} ${t(category ? categoryInfo[category].name : 'new listings').toLowerCase()}`}
          : <a href={sitePath(`/feed.xml${feedQuery(search, category)}`)}>{t('RSS feed')}</a>
          <span aria-hidden="true">·</span>
          <a href={sitePath(`/calendar.ics${feedQuery(search, category)}`)}>{t('Deadline calendar (.ics)')}</a>
        </p>

        <div className="catalog-layout">
          <section className="results" id="catalog-results" aria-labelledby="results-heading">
            <div className="section-heading results-heading">
              <h2 id="results-heading">{t(category ? 'Listings' : 'All opportunities')}</h2>
              <output>
                {page.available &&
                  pick(
                    locale,
                    `${page.total.toLocaleString('en-GB')} ${page.total === 1 ? 'result' : 'results'}`,
                    `${page.total.toLocaleString('id-ID')} hasil`,
                  )}
              </output>
            </div>
            <div className="search-field">
              <Search size={23} aria-hidden="true" />
              <label className="sr-only" htmlFor="opportunity-search">
                {t('Search opportunities')}
              </label>
              <input
                id="opportunity-search"
                ref={searchInput}
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t('Title, organization, or location')}
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('')
                    searchInput.current?.focus()
                  }}
                  aria-label={t('Clear search')}
                >
                  <X size={18} aria-hidden="true" />
                </button>
              )}
            </div>
            <div className="filters">
              <fieldset className="filter-buttons">
                <legend className="sr-only">{t('Location')}</legend>
                <button type="button" aria-pressed={!search.region} onClick={() => update({ region: undefined })}>
                  {t('All locations')}
                </button>
                {(Object.keys(regionInfo) as Region[]).map((value) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={search.region === value}
                    onClick={() => update({ region: value })}
                  >
                    {t(regionInfo[value])}
                  </button>
                ))}
              </fieldset>
              <div className="select-filters">
                {category !== 'other' && (
                  <label className="sort">
                    <span className="sr-only">{t('Filter by field')}</span>
                    <select
                      value={search.field ?? 'all'}
                      onChange={(event) =>
                        update({ field: event.target.value === 'all' ? undefined : (event.target.value as Field) })
                      }
                    >
                      <option value="all">{t('All fields')}</option>
                      {fields.map((value) => (
                        <option key={value} value={value}>
                          {t(fieldInfo[value])}
                        </option>
                      ))}
                    </select>
                    <ChevronDown size={16} aria-hidden="true" />
                  </label>
                )}
                <label className="sort">
                  <span className="sr-only">{t('Filter by deadline')}</span>
                  <select
                    value={search.due ?? 'any'}
                    onChange={(event) =>
                      update({ due: event.target.value === 'any' ? undefined : (Number(event.target.value) as 7 | 30) })
                    }
                  >
                    <option value="any">{t('Any deadline')}</option>
                    {([7, 30] as const).map((value) => (
                      <option key={value} value={value}>
                        {t(deadlineWindows[value])}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={16} aria-hidden="true" />
                </label>
                <label className="sort">
                  <span className="sr-only">{t('Sort listings')}</span>
                  <select
                    value={search.sort ?? 'recent'}
                    onChange={(event) =>
                      update({
                        sort:
                          event.target.value === 'recent' ? undefined : (event.target.value as 'deadline' | 'newest'),
                      })
                    }
                  >
                    <option value="recent">{t(search.q ? 'Best match' : 'Recently checked')}</option>
                    <option value="deadline">{t('Earliest deadline')}</option>
                    <option value="newest">{t('Newest first')}</option>
                  </select>
                  <ChevronDown size={16} aria-hidden="true" />
                </label>
              </div>
            </div>
            {showWorkModes && (
              <div className="work-modes">
                <fieldset className="filter-buttons">
                  <legend>{t('Work arrangements')}</legend>
                  {(['all', ...workModes, 'remote-indonesia'] as const).map((value) => (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={(search.mode ?? 'all') === value}
                      onClick={() => update({ mode: value === 'all' ? undefined : value })}
                    >
                      {t(
                        value === 'all'
                          ? 'Any'
                          : value === 'remote-indonesia'
                            ? 'Remote, open to Indonesia'
                            : workModeInfo[value].name,
                      )}
                    </button>
                  ))}
                </fieldset>
                {search.mode === 'remote' && (
                  <p className="mode-note">{t('Check each role for country or time zone restrictions.')}</p>
                )}
                {search.mode === 'remote-indonesia' && (
                  <p className="mode-note">
                    {t(
                      'Remote roles whose listing hires worldwide or in Asia and sets no residency or work permit rule.',
                    )}
                  </p>
                )}
                {category !== 'internship' && (
                  <fieldset className="filter-buttons experience">
                    <legend>{t('Experience')}</legend>
                    <button type="button" aria-pressed={!search.level} onClick={() => update({ level: undefined })}>
                      {t('Any')}
                    </button>
                    <button
                      type="button"
                      aria-pressed={search.level === 'entry'}
                      onClick={() => update({ level: 'entry' })}
                    >
                      {t('Fresh graduate friendly')}
                    </button>
                  </fieldset>
                )}
                {search.level === 'entry' && (
                  <p className="mode-note">
                    {t(
                      'Junior, associate, and graduate titles, or listings that welcome fresh graduates or ask for under two years of experience.',
                    )}
                  </p>
                )}
              </div>
            )}
            {page.featured.length > 0 && (
              <a className="featured-jump" href="#featured">
                {t('Featured listings')}
              </a>
            )}
            {page.items.length ? (
              <>
                <ul className="result-list" ref={results}>
                  {page.items.map((item) => (
                    <ResultItem key={item.id} item={item} now={now} />
                  ))}
                </ul>
                {page.items.length < page.total && (
                  <button
                    className="button button-outline load-more"
                    type="button"
                    onClick={() => go({ ...latest.current, limit: Math.min(limit + pageSize, 300) })}
                  >
                    {t('Show more listings')}
                  </button>
                )}
              </>
            ) : (
              <div className="empty-state" aria-live="polite">
                <h3>
                  {t(
                    !page.available
                      ? 'The catalogue is unavailable'
                      : hasFilters
                        ? 'No matching listings'
                        : 'No verified listings yet',
                  )}
                </h3>
                <p>
                  {t(
                    !page.available
                      ? 'Try reloading the page.'
                      : hasFilters
                        ? 'Try a different search or clear one of the filters.'
                        : 'Listings appear once the source and application page pass verification.',
                  )}
                </p>
                {!page.available && (
                  <button className="button button-outline" type="button" onClick={() => void router.invalidate()}>
                    {t('Reload catalogue')}
                  </button>
                )}
                {page.available && hasFilters && (
                  <button className="button button-outline" type="button" onClick={clearFilters}>
                    {t('Clear search and filters')}
                  </button>
                )}
              </div>
            )}
          </section>
          {page.available && <Featured items={page.featured} category={category} />}
        </div>
      </div>
    </main>
  )
}
