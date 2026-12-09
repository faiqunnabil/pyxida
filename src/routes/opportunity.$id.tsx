import { createFileRoute, Link, notFound } from '@tanstack/react-router'
import { CalendarDays, MapPin, ShieldCheck } from 'lucide-react'
import { getOpportunity } from '../catalog.functions'
import { dateLabel } from '../components/catalog'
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

export const Route = createFileRoute('/opportunity/$id')({
  loader: async ({ params }) => {
    const opportunity = /^[a-f0-9]{24}$/.test(params.id) ? await getOpportunity({ data: { id: params.id } }) : null
    if (!opportunity) throw notFound()
    return opportunity
  },
  head: ({ loaderData }) => (loaderData ? { meta: [{ title: `${loaderData.title} | Pyxida` }] } : {}),
  component: OpportunityDetail,
})

function OpportunityDetail() {
  const item = Route.useLoaderData()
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
              <a className="button button-outline" href={`/calendar.ics?id=${item.id}`} download>
                <CalendarDays size={17} aria-hidden="true" />
                Add deadline to calendar
              </a>
            )}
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
        </aside>
      </div>
    </main>
  )
}
