import { Link, useRouter } from '@tanstack/react-router'
import { CalendarDays, ChevronDown, MapPin, Rss, Search, ShieldCheck, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { categoryInfo, fieldInfo, fields, isNew, regionInfo, workModeInfo, workModes } from '../opportunity'
import type { Catalog, Category, Field, Opportunity, Region, WorkMode } from '../opportunity'

const pageSize = 15
const deadlineWindows = { any: 'Any deadline', '7': 'Closing within 7 days', '30': 'Closing within 30 days' }
type DeadlineWindow = keyof typeof deadlineWindows

export function dateLabel(value: string, withTime = false) {
  return new Intl.DateTimeFormat('en-GB', {
    dateStyle: 'medium',
    timeStyle: withTime ? 'short' : undefined,
    timeZone: 'Asia/Jakarta',
  }).format(new Date(value))
}

function Deadline({ item }: { item: Opportunity }) {
  return (
    <span className="deadline">
      <CalendarDays size={15} aria-hidden="true" />
      {item.deadline ? <time dateTime={item.deadline}>Deadline {dateLabel(item.deadline)}</time> : 'No deadline listed'}
    </span>
  )
}

function Featured({ items, category }: { items: Opportunity[]; category?: Category }) {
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
        <h2 id="featured">{category ? categoryInfo[category].group : 'Featured opportunities'}</h2>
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
                  {item.workMode ? ` · ${workModeInfo[item.workMode].name}` : ''}
                </span>
                <Deadline item={item} />
              </div>
            </article>
          ))}
        </div>
      ) : (
        <p className="featured-empty">No featured listings in this view.</p>
      )}
    </section>
  )
}

export function CatalogScreen({ catalog, category }: { catalog: Catalog; category?: Category }) {
  const [query, setQuery] = useState('')
  const [region, setRegion] = useState<Region | 'all'>('all')
  const [sort, setSort] = useState('recent')
  const [limit, setLimit] = useState(pageSize)
  const [field, setField] = useState<Field | 'all'>('all')
  const [mode, setMode] = useState<WorkMode | 'all'>('all')
  const [due, setDue] = useState<DeadlineWindow>('any')
  const [now] = useState(() => Date.now())
  const searchInput = useRef<HTMLInputElement>(null)
  const results = useRef<HTMLUListElement>(null)
  const router = useRouter()
  const base = catalog.items.filter((item) => !category || item.category === category)
  const showWorkModes = category === 'internship' || category === 'full-time' || category === 'contract'
  const term = query.toLocaleLowerCase('en').trim()
  const narrowed = base.filter(
    (item) =>
      (field === 'all' || item.field === field) &&
      (!term ||
        `${item.title} ${item.organization} ${item.location} ${item.description} ${item.subtype} ${item.field ? fieldInfo[item.field] : ''}`
          .toLocaleLowerCase('en')
          .includes(term)),
  )
  const matching = narrowed.filter((item) => region === 'all' || item.region === region)
  const dueBy = due === 'any' ? Infinity : now + Number(due) * 86_400_000
  const filtered = matching.filter(
    (item) =>
      (mode === 'all' || item.workMode === mode) &&
      (dueBy === Infinity || (item.deadline !== null && Date.parse(item.deadline) <= dueBy)),
  )
  const displayed =
    sort === 'deadline'
      ? [...filtered].sort((left, right) => (left.deadline ?? '9999').localeCompare(right.deadline ?? '9999'))
      : sort === 'newest'
        ? [...filtered].sort((left, right) => (right.firstSeenAt ?? '').localeCompare(left.firstSeenAt ?? ''))
        : filtered
  const hasFilters = Boolean(term || region !== 'all' || field !== 'all' || mode !== 'all' || due !== 'any')

  useEffect(() => {
    if (limit > pageSize) results.current?.children[limit - pageSize]?.querySelector<HTMLAnchorElement>('a')?.focus()
  }, [limit])

  function clearFilters() {
    setQuery('')
    setRegion('all')
    setField('all')
    setMode('all')
    setDue('any')
    setLimit(pageSize)
    searchInput.current?.focus()
  }

  return (
    <main id="main" tabIndex={-1}>
      <div className="wrap">
        <section className={`hero ${category ? 'hero-category' : ''}`} aria-labelledby="page-title">
          <div className="hero-copy">
            <h1 id="page-title">
              {category ? (
                categoryInfo[category].name
              ) : (
                <>
                  Find your next <em>opportunity.</em>
                </>
              )}
            </h1>
            <p>
              {category
                ? categoryInfo[category].blurb
                : 'Verified tech jobs, events, and study programs in Indonesia and abroad.'}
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
          {catalog.lastRun ? (
            <span>
              Last checked{' '}
              <time dateTime={new Date(catalog.lastRun).toISOString()}>{dateLabel(catalog.lastRun, true)}</time> Jakarta
              time
            </span>
          ) : (
            <span>Verification status</span>
          )}
          <Link to="/verification">Sources and checks</Link>
        </div>
        <p className="subscribe">
          <Rss size={15} aria-hidden="true" />
          Follow {category ? categoryInfo[category].name.toLowerCase() : 'new listings'}:{' '}
          <a href={`/feed.xml${category ? `?category=${category}` : ''}`}>RSS feed</a>
          <span aria-hidden="true">·</span>
          <a href={`/calendar.ics${category ? `?category=${category}` : ''}`}>Deadline calendar (.ics)</a>
        </p>

        <div className="catalog-layout">
          <section className="results" id="catalog-results" aria-labelledby="results-heading">
            <div className="section-heading results-heading">
              <h2 id="results-heading">{category ? 'Listings' : 'All opportunities'}</h2>
              <output>
                {catalog.available &&
                  `${displayed.length.toLocaleString('en-GB')} ${displayed.length === 1 ? 'result' : 'results'}`}
              </output>
            </div>
            <div className="search-field">
              <Search size={23} aria-hidden="true" />
              <label className="sr-only" htmlFor="opportunity-search">
                Search opportunities
              </label>
              <input
                id="opportunity-search"
                ref={searchInput}
                type="search"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value)
                  setLimit(pageSize)
                }}
                placeholder="Title, organization, or location"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('')
                    setLimit(pageSize)
                    searchInput.current?.focus()
                  }}
                  aria-label="Clear search"
                >
                  <X size={18} aria-hidden="true" />
                </button>
              )}
            </div>
            <div className="filters">
              <fieldset className="filter-buttons">
                <legend className="sr-only">Location</legend>
                <button
                  type="button"
                  aria-pressed={region === 'all'}
                  onClick={() => {
                    setRegion('all')
                    setLimit(pageSize)
                  }}
                >
                  All locations
                </button>
                {(Object.keys(regionInfo) as Region[]).map((value) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={region === value}
                    onClick={() => {
                      setRegion(value)
                      setLimit(pageSize)
                    }}
                  >
                    {regionInfo[value]}
                  </button>
                ))}
              </fieldset>
              <div className="select-filters">
                {category !== 'other' && (
                  <label className="sort">
                    <span className="sr-only">Filter by field</span>
                    <select
                      value={field}
                      onChange={(event) => {
                        setField(event.target.value as Field | 'all')
                        setLimit(pageSize)
                      }}
                    >
                      <option value="all">All fields</option>
                      {fields.map((value) => (
                        <option key={value} value={value}>
                          {fieldInfo[value]}
                        </option>
                      ))}
                    </select>
                    <ChevronDown size={16} aria-hidden="true" />
                  </label>
                )}
                <label className="sort">
                  <span className="sr-only">Filter by deadline</span>
                  <select
                    value={due}
                    onChange={(event) => {
                      setDue(event.target.value as DeadlineWindow)
                      setLimit(pageSize)
                    }}
                  >
                    {(Object.keys(deadlineWindows) as DeadlineWindow[]).map((value) => (
                      <option key={value} value={value}>
                        {deadlineWindows[value]}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={16} aria-hidden="true" />
                </label>
                <label className="sort">
                  <span className="sr-only">Sort listings</span>
                  <select
                    value={sort}
                    onChange={(event) => {
                      setSort(event.target.value)
                      setLimit(pageSize)
                    }}
                  >
                    <option value="recent">Recently checked</option>
                    <option value="deadline">Earliest deadline</option>
                    <option value="newest">Newest first</option>
                  </select>
                  <ChevronDown size={16} aria-hidden="true" />
                </label>
              </div>
            </div>
            {showWorkModes && (
              <div className="work-modes">
                <fieldset className="filter-buttons">
                  <legend>Work arrangements</legend>
                  {(['all', ...workModes] as const).map((value) => (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={mode === value}
                      onClick={() => {
                        setMode(value)
                        setLimit(pageSize)
                      }}
                    >
                      {value === 'all' ? 'Any' : workModeInfo[value].name}
                    </button>
                  ))}
                </fieldset>
                {mode === 'remote' && (
                  <p className="mode-note">Check each role for country or time zone restrictions.</p>
                )}
              </div>
            )}
            {filtered.some((item) => item.featured) && (
              <a className="featured-jump" href="#featured">
                Featured listings
              </a>
            )}
            {displayed.length ? (
              <>
                <ul className="result-list" ref={results}>
                  {displayed.slice(0, limit).map((item) => (
                    <li key={item.id}>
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
                          {item.organization} <span>·</span> {item.subtype}
                          {item.field ? ` · ${fieldInfo[item.field]}` : ''}
                        </p>
                        <h3>
                          <Link to="/opportunity/$id" params={{ id: item.id }}>
                            {item.title}
                          </Link>
                          {isNew(item, now) && <span className="new-badge">New</span>}
                        </h3>
                      </div>
                      <div className="result-meta">
                        <span>
                          <MapPin size={15} aria-hidden="true" />
                          {item.location}
                          {item.workMode ? ` · ${workModeInfo[item.workMode].name}` : ''}
                        </span>
                        <Deadline item={item} />
                      </div>
                    </li>
                  ))}
                </ul>
                {limit < displayed.length && (
                  <button
                    className="button button-outline load-more"
                    type="button"
                    onClick={() => setLimit((value) => value + pageSize)}
                  >
                    Show more listings
                  </button>
                )}
              </>
            ) : (
              <div className="empty-state" aria-live="polite">
                <h3>
                  {!catalog.available
                    ? 'The catalogue is unavailable'
                    : hasFilters
                      ? 'No matching listings'
                      : 'No verified listings yet'}
                </h3>
                <p>
                  {!catalog.available
                    ? 'Try reloading the page.'
                    : hasFilters
                      ? 'Try a different search or clear one of the filters.'
                      : 'Listings appear once the source and application page pass verification.'}
                </p>
                {!catalog.available && (
                  <button className="button button-outline" type="button" onClick={() => void router.invalidate()}>
                    Reload catalogue
                  </button>
                )}
                {catalog.available && hasFilters && (
                  <button className="button button-outline" type="button" onClick={clearFilters}>
                    Clear search and filters
                  </button>
                )}
              </div>
            )}
          </section>
          {catalog.available && <Featured items={filtered} category={category} />}
        </div>
      </div>
    </main>
  )
}
