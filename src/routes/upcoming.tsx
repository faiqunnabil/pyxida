import { createFileRoute, Link } from '@tanstack/react-router'
import { BellRing } from 'lucide-react'
import { useState } from 'react'
import { getOpenProgrammes } from '../catalog.functions'
import { dateLabel } from '../components/catalog'
import { nextOpenings, seasonalProgrammes } from '../programmes'
import { sitePath } from '../site'
import { pick, translate, useLocale } from '../i18n'

export const Route = createFileRoute('/upcoming')({
  loader: () => getOpenProgrammes(),
  head: ({ match }) => {
    const t = (text: string) => translate(match.context.locale, text)
    return {
      meta: [
        { title: `${t('Upcoming programmes')} | Pyxida` },
        {
          name: 'description',
          content: t(
            'When LPDP, Beasiswa Indonesia Bangkit, Rekrutmen Bersama BUMN and MagangHub usually open, with reminders.',
          ),
        },
      ],
    }
  },
  component: Upcoming,
})

function Upcoming() {
  const open = Route.useLoaderData()
  const [now] = useState(() => new Date())
  const locale = useLocale()
  const t = (text: string) => translate(locale, text)
  const day = (date: string) => dateLabel(`${date}T00:00:00+07:00`, false, locale)
  const programmes = seasonalProgrammes
    .map((programme) => ({ ...programme, next: nextOpenings(programme, now) }))
    .sort((left, right) => (left.next[0]?.date ?? '9999').localeCompare(right.next[0]?.date ?? '9999'))
  return (
    <main className="wrap detail upcoming" id="main" tabIndex={-1}>
      <p className="label">{t('Seasonal programmes')}</p>
      <h1>{t('Upcoming programmes')}</h1>
      <p>
        {t(
          'These national programmes open once or twice a year. The expected dates are estimates from past rounds, so always confirm on the official site.',
        )}{' '}
        <a href={sitePath('/upcoming.ics')}>{t('Subscribe to every reminder')}</a>.
      </p>
      <ul className="programme-list">
        {programmes.map((programme) => {
          const listing = open[programme.slug]
          return (
            <li key={programme.slug}>
              <section aria-labelledby={`${programme.slug}-title`}>
                <h2 id={`${programme.slug}-title`}>{t(programme.name)}</h2>
                <p className="label">{t(programme.organizer)}</p>
                <p>{t(programme.summary)}</p>
                {listing ? (
                  <p className="programme-open">
                    {t('Registration is open now:')}{' '}
                    <Link to="/opportunity/$id" params={{ id: listing.id }}>
                      {listing.title}
                    </Link>
                  </p>
                ) : programme.next.length ? (
                  <p>
                    {t('Expected next:')}{' '}
                    {programme.next.map(({ round, date }, index) => (
                      <span key={round}>
                        {index > 0 && ', '}
                        {programme.next.length > 1 && `${t(round)} `}
                        {t('around')} <time dateTime={date}>{day(date)}</time>
                      </span>
                    ))}
                  </p>
                ) : null}
                <p className="programme-pattern">{t(programme.pattern)}</p>
                <details>
                  <summary>{t('Past rounds')}</summary>
                  <ul>
                    {programme.openings.map((opening) => (
                      <li key={opening.round}>
                        {t(opening.round)}:{' '}
                        {opening.opened ? (
                          <>
                            <time dateTime={opening.opened}>{day(opening.opened)}</time> {t('to')}{' '}
                          </>
                        ) : (
                          `${t('until')} `
                        )}
                        <time dateTime={opening.closed}>{day(opening.closed)}</time> (
                        <a href={opening.source} target="_blank" rel="noopener noreferrer">
                          {t('source')}
                          <span className="sr-only">
                            {pick(
                              locale,
                              ` for ${opening.round} in a new tab`,
                              ` untuk ${t(opening.round)} di tab baru`,
                            )}
                          </span>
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
                    {t('Official site')}
                    <span className="sr-only">
                      {pick(locale, ` of ${programme.name} in a new tab`, ` ${t(programme.name)} di tab baru`)}
                    </span>
                  </a>
                  {programme.usual && (
                    <a
                      className="button button-outline"
                      href={sitePath(`/upcoming.ics?programme=${programme.slug}`)}
                      download
                    >
                      <BellRing size={17} aria-hidden="true" />
                      {t('Remind me')}
                      <span className="sr-only">
                        {pick(locale, ` when ${programme.name} opens`, ` saat ${t(programme.name)} dibuka`)}
                      </span>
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
