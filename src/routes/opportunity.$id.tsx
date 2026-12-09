import { createFileRoute, Link, notFound } from '@tanstack/react-router'
import { CalendarDays, MapPin, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { getOpportunity, getSimilar } from '../catalog.functions'
import { dateLabel, ResultItem } from '../components/catalog'
import { SaveButton } from '../components/saved'
import {
  categoryInfo,
  companySlug,
  evidenceLabel,
  fieldInfo,
  isJobCategory,
  regionInfo,
  sectionUrls,
  workModeInfo,
} from '../opportunity'
import { sitePath } from '../site'

export const Route = createFileRoute('/opportunity/$id')({
  loader: async ({ params }) => {
    if (!/^[a-f0-9]{24}$/.test(params.id)) throw notFound()
    const [opportunity, similar] = await Promise.all([
      getOpportunity({ data: { id: params.id } }),
      getSimilar({ data: { id: params.id } }),
    ])
    if (!opportunity) throw notFound()
    return { ...opportunity, similar }
  },
  head: ({ loaderData }) => {
    if (!loaderData) return {}
    const title = `${loaderData.title} | ${loaderData.organization}`
    const description = [
      loaderData.subtype,
      loaderData.location,
      loaderData.deadline ? `Deadline ${dateLabel(loaderData.deadline)}` : 'No deadline listed',
    ].join(' · ')
    return {
      meta: [
        { title: `${loaderData.title} | Pyxida` },
        { name: 'description', content: description },
        { property: 'og:type', content: 'website' },
        { property: 'og:site_name', content: 'Pyxida' },
        { property: 'og:title', content: title },
        { property: 'og:description', content: description },
        { name: 'twitter:card', content: 'summary' },
      ],
    }
  },
  component: OpportunityDetail,
})

const reportUrl = (item: { id: string; title: string; organization: string }) =>
  `https://github.com/faiqunnabil/pyxida/issues/new?${new URLSearchParams({
    title: `Listing problem: ${item.title} (${item.organization})`,
    body: `Listing: /opportunity/${item.id}

What is wrong (closed, wrong deadline, wrong category, broken link, other)?
`,
  })}`

function OpportunityDetail() {
  const item = Route.useLoaderData()
  const [now] = useState(() => Date.now())
  return (
    <main className="wrap detail" id="main" tabIndex={-1}>
      <Link className="breadcrumb" to="/$section" params={{ section: sectionUrls[item.category] }}>
        {categoryInfo[item.category].name}
      </Link>
      <div className="detail-grid">
        <article>
          <p className="label">
            {item.subtype} ·{' '}
            <Link to="/company/$slug" params={{ slug: companySlug(item.organization) }}>
              {item.organization}
            </Link>
            {item.field ? ` · ${fieldInfo[item.field]}` : ''}
          </p>
          <h1>{item.title}</h1>
          <div className="detail-meta">
            <p>
              <MapPin size={18} aria-hidden="true" />
              <span>
                {item.location}
                {item.location === regionInfo[item.region] ? '' : ` · ${regionInfo[item.region]}`}
              </span>
            </p>
            <p>
              <CalendarDays size={18} aria-hidden="true" />
              <span>
                {item.deadline ? (
                  <>
                    Deadline <time dateTime={item.deadline}>{dateLabel(item.deadline, true)}</time> Jakarta time
                  </>
                ) : (
                  'No deadline listed'
                )}
              </span>
            </p>
          </div>
          {isJobCategory(item.category) && (
            <p>
              Work arrangement{' '}
              <strong>{item.workMode ? workModeInfo[item.workMode].name : 'not specified by the employer'}</strong>.
            </p>
          )}
          {item.description && <p>{item.description}</p>}
          <div className="detail-actions">
            <a className="button button-primary" href={item.applicationUrl} target="_blank" rel="noopener noreferrer">
              Open application page<span className="sr-only"> in a new tab</span>
            </a>
            {item.listingUrl !== item.applicationUrl && (
              <a className="button button-outline" href={item.listingUrl} target="_blank" rel="noopener noreferrer">
                View official listing<span className="sr-only"> in a new tab</span>
              </a>
            )}
            {item.deadline && (
              <a className="button button-outline" href={sitePath(`/calendar.ics?id=${item.id}`)} download>
                <CalendarDays size={17} aria-hidden="true" />
                Add deadline to calendar
              </a>
            )}
            <SaveButton id={item.id} title={item.title} />
          </div>
        </article>
        <aside className="evidence">
          <h2>
            <ShieldCheck size={23} aria-hidden="true" /> Verification evidence
          </h2>
          <p>
            Checked <time dateTime={item.verifiedAt}>{dateLabel(item.verifiedAt, true)}</time> Jakarta time.
          </p>
          <ul>
            {item.evidence.map((proof) => (
              <li key={proof.kind}>
                <a href={proof.url} target="_blank" rel="noopener noreferrer">
                  {evidenceLabel(proof.kind, item.deadline !== null)}
                  <span className="sr-only"> in a new tab</span>
                </a>
                <span>{new URL(proof.url).hostname}</span>
              </li>
            ))}
          </ul>
          {item.review && (
            <section className="review-notes" aria-labelledby="review-title">
              <h3 id="review-title">AI review</h3>
              <p>
                {item.review.model} read the listing on{' '}
                <time dateTime={item.review.checkedAt}>{dateLabel(item.review.checkedAt, true)}</time> Jakarta time.
              </p>
              <ul>
                {item.review.notes.map((note) => (
                  <li key={note}>{note}</li>
                ))}
              </ul>
            </section>
          )}
          <Link to="/verification">Read the verification method</Link>
          <a className="report-link" href={reportUrl(item)} target="_blank" rel="noopener noreferrer">
            Report a problem with this listing<span className="sr-only"> in a new tab</span>
          </a>
        </aside>
      </div>
      {item.similar.length > 0 && (
        <section className="similar" aria-labelledby="similar-title">
          <h2 id="similar-title">Similar opportunities</h2>
          <ul className="result-list">
            {item.similar.map((entry) => (
              <ResultItem key={entry.id} item={entry} now={now} />
            ))}
          </ul>
        </section>
      )}
    </main>
  )
}
