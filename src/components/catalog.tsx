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
    </section>
  )
}

function FilterSelect({
  label,
  value,
  options,
  onChange,
  plain = false,
}: {
  label: string
  value: string
  options: (readonly [string, string])[]
  onChange: (value: string) => void
  plain?: boolean
}) {
  return (
    <label className={`sort${!plain && value !== options[0][0] ? ' active' : ''}`}>
      <span className="sr-only">{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map(([option, text]) => (
          <option key={option} value={option}>
            {text}
          </option>
        ))}
      </select>
      <ChevronDown size={16} aria-hidden="true" />
    </label>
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
  const filtersSet = Boolean(search.region || search.field || search.mode || search.level || search.due)
  const hasFilters = Boolean(search.q) || filtersSet
  const notes = [
    search.mode === 'remote' && 'Check each role for country or time zone restrictions.',
    search.mode === 'remote-indonesia' &&
      'Remote roles whose listing hires worldwide or in Asia and sets no residency or work permit rule.',
    search.level === 'entry' &&
      'Junior, associate, and graduate titles, or listings that welcome fresh graduates or ask for under two years of experience.',
  ].filter((note): note is string => Boolean(note))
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

  function resetFilters() {
    go({ q: latest.current.q, sort: latest.current.sort })
  }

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

        <div className={`catalog-layout${page.available && page.featured.length > 0 ? '' : ' single'}`}>
          <section className="results" id="catalog-results" aria-labelledby="results-heading">
            <div className="section-heading results-heading">
              <h2 id="results-heading">{t(category ? 'Listings' : 'All opportunities')}</h2>
              <div className="results-tools">
                <output>
                  {page.available &&
                    pick(
                      locale,
                      `${page.total.toLocaleString('en-GB')} ${page.total === 1 ? 'result' : 'results'}`,
                      `${page.total.toLocaleString('id-ID')} hasil`,
                    )}
                </output>
                <FilterSelect
                  label={t('Sort listings')}
                  value={search.sort ?? 'recent'}
                  onChange={(value) =>
                    update({ sort: value === 'recent' ? undefined : (value as 'deadline' | 'newest') })
                  }
                  options={[
                    ['recent', t(search.q ? 'Best match' : 'Recently checked')],
                    ['deadline', t('Earliest deadline')],
                    ['newest', t('Newest first')],
                  ]}
                  plain
                />
              </div>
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
              <FilterSelect
                label={t('Location')}
                value={search.region ?? 'all'}
                onChange={(value) => update({ region: value === 'all' ? undefined : (value as Region) })}
                options={[
                  ['all', t('All locations')],
                  ...(Object.keys(regionInfo) as Region[]).map((value) => [value, t(regionInfo[value])] as const),
                ]}
              />
              {category !== 'other' && (
                <FilterSelect
                  label={t('Filter by field')}
                  value={search.field ?? 'all'}
                  onChange={(value) => update({ field: value === 'all' ? undefined : (value as Field) })}
                  options={[['all', t('All fields')], ...fields.map((value) => [value, t(fieldInfo[value])] as const)]}
                />
              )}
              <FilterSelect
                label={t('Filter by deadline')}
                value={String(search.due ?? 'any')}
                onChange={(value) => update({ due: value === 'any' ? undefined : (Number(value) as 7 | 30) })}
                options={[
                  ['any', t('Any deadline')],
                  ...([7, 30] as const).map((value) => [String(value), t(deadlineWindows[value])] as const),
                ]}
              />
              {showWorkModes && (
                <FilterSelect
                  label={t('Work arrangements')}
                  value={search.mode ?? 'all'}
                  onChange={(value) => update({ mode: value === 'all' ? undefined : (value as ListingSearch['mode']) })}
                  options={[
                    ['all', t('Any arrangement')],
                    ...workModes.map((value) => [value, t(workModeInfo[value].name)] as const),
                    ['remote-indonesia', t('Remote, open to Indonesia')],
                  ]}
                />
              )}
              {showWorkModes && category !== 'internship' && (
                <FilterSelect
                  label={t('Experience')}
                  value={search.level ?? 'all'}
                  onChange={(value) => update({ level: value === 'entry' ? 'entry' : undefined })}
                  options={[
                    ['all', t('Any experience')],
                    ['entry', t('Fresh graduate friendly')],
                  ]}
                />
              )}
              {filtersSet && (
                <button className="text-button reset-filters" type="button" onClick={resetFilters}>
                  {t('Reset filters')}
                </button>
              )}
            </div>
            {notes.length > 0 && <p className="mode-note">{notes.map(t).join(' ')}</p>}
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
          {page.available && page.featured.length > 0 && <Featured items={page.featured} category={category} />}
        </div>
      </div>
    </main>
  )
}
