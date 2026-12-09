import { createFileRoute, Link } from '@tanstack/react-router'
import { BellRing } from 'lucide-react'
import { useState } from 'react'
import { getOpenProgrammes } from '../catalog.functions'
import { dateLabel } from '../components/catalog'
import { nextOpenings, seasonalProgrammes } from '../programmes'
import { sitePath } from '../site'

export const Route = createFileRoute('/upcoming')({
  loader: () => getOpenProgrammes(),
  head: () => ({
    meta: [
      { title: 'Upcoming programmes | Pyxida' },
      {
        name: 'description',
        content:
          'When LPDP, Beasiswa Indonesia Bangkit, Rekrutmen Bersama BUMN and MagangHub usually open, with reminders.',
      },
    ],
  }),
  component: Upcoming,
})

function Upcoming() {
  const open = Route.useLoaderData()
  const [now] = useState(() => new Date())
  const programmes = seasonalProgrammes
    .map((programme) => ({ ...programme, next: nextOpenings(programme, now) }))
    .sort((left, right) => (left.next[0]?.date ?? '9999').localeCompare(right.next[0]?.date ?? '9999'))
  return (
    <main className="wrap detail upcoming" id="main" tabIndex={-1}>
      <p className="label">Seasonal programmes</p>
      <h1>Upcoming programmes</h1>
      <p>
        These national programmes open once or twice a year. The expected dates are estimates from past rounds, so
        always confirm on the official site. <a href={sitePath('/upcoming.ics')}>Subscribe to every reminder</a>.
      </p>
      <ul className="programme-list">
        {programmes.map((programme) => {
          const listing = open[programme.slug]
          return (
            <li key={programme.slug}>
              <section aria-labelledby={`${programme.slug}-title`}>
                <h2 id={`${programme.slug}-title`}>{programme.name}</h2>
                <p className="label">{programme.organizer}</p>
                <p>{programme.summary}</p>
                {listing ? (
                  <p className="programme-open">
                    Registration is open now:{' '}
                    <Link to="/opportunity/$id" params={{ id: listing.id }}>
                      {listing.title}
                    </Link>
                  </p>
                ) : programme.next.length ? (
                  <p>
                    Expected next:{' '}
                    {programme.next.map(({ round, date }, index) => (
                      <span key={round}>
                        {index > 0 && ', '}
                        {programme.next.length > 1 && `${round} `}
                        around <time dateTime={date}>{dateLabel(`${date}T00:00:00+07:00`)}</time>
                      </span>
                    ))}
                  </p>
                ) : null}
                <p className="programme-pattern">{programme.pattern}</p>
                <details>
                  <summary>Past rounds</summary>
                  <ul>
                    {programme.openings.map((opening) => (
                      <li key={opening.round}>
                        {opening.round}:{' '}
                        {opening.opened ? (
                          <>
                            <time dateTime={opening.opened}>{dateLabel(`${opening.opened}T00:00:00+07:00`)}</time>{' '}
                            to{' '}
                          </>
                        ) : (
                          'until '
                        )}
                        <time dateTime={opening.closed}>{dateLabel(`${opening.closed}T00:00:00+07:00`)}</time> (
                        <a href={opening.source} target="_blank" rel="noopener noreferrer">
                          source<span className="sr-only"> for {opening.round} in a new tab</span>
                        </a>
                        )
                      </li>
                    ))}
                  </ul>
                </details>
                <div className="detail-actions">
                  <a
                    className="button button-outline"
                    href={programme.officialUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Official site<span className="sr-only"> of {programme.name} in a new tab</span>
                  </a>
                  {programme.usual && (
                    <a
                      className="button button-outline"
                      href={sitePath(`/upcoming.ics?programme=${programme.slug}`)}
                      download
                    >
                      <BellRing size={17} aria-hidden="true" />
                      Remind me<span className="sr-only"> when {programme.name} opens</span>
                    </a>
                  )}
                </div>
              </section>
            </li>
          )
        })}
      </ul>
    </main>
  )
}
