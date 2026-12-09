import { createFileRoute, Link } from '@tanstack/react-router'
import { CalendarDays } from 'lucide-react'
import { useEffect, useState } from 'react'
import { getSavedListings } from '../catalog.functions'
import { ResultItem } from '../components/catalog'
import { setSaved, useSaved } from '../components/saved'
import type { Listing } from '../opportunity'
import { sitePath } from '../site'
import { pick, translate, useLocale } from '../i18n'

export const Route = createFileRoute('/saved')({
  head: ({ match }) => ({ meta: [{ title: `${translate(match.context.locale, 'Saved listings')} | Pyxida` }] }),
  component: Saved,
})

function Saved() {
  const ids = useSaved()
  const key = ids.join(',')
  const [items, setItems] = useState<Listing[] | null>(null)
  const [now] = useState(() => Date.now())
  const locale = useLocale()
  const t = (text: string) => translate(locale, text)

  useEffect(() => {
    let current = true
    void getSavedListings({ data: { ids: key ? key.split(',') : [] } }).then((found) => current && setItems(found))
    return () => {
      current = false
    }
  }, [key])

  const closed = items ? ids.filter((id) => !items.some((item) => item.id === id)) : []
  const withDeadline = items?.filter((item) => item.deadline) ?? []

  return (
    <main className="wrap detail" id="main" tabIndex={-1}>
      <p className="label">{t('Saved in this browser')}</p>
      <h1>{t('Saved listings')}</h1>
      {items === null ? (
        <p aria-live="polite">{t('Loading saved listings…')}</p>
      ) : items.length ? (
        <>
          <p className="saved-actions">
            {pick(
              locale,
              `${items.length} open ${items.length === 1 ? 'listing' : 'listings'}.`,
              `${items.length} listing masih dibuka.`,
            )}
            {withDeadline.length > 0 && (
              <a
                className="button button-outline"
                href={sitePath(`/calendar.ics?ids=${withDeadline.map((item) => item.id).join(',')}`)}
              >
                <CalendarDays size={17} aria-hidden="true" />
                {t('Add saved deadlines to calendar')}
              </a>
            )}
          </p>
          <ul className="result-list">
            {items.map((item) => (
              <ResultItem key={item.id} item={item} now={now} />
            ))}
          </ul>
        </>
      ) : (
        <p>
          {t('Nothing saved yet. Use the bookmark button on any listing to keep it here.')}{' '}
          <Link to="/">{t('Browse opportunities')}</Link>
        </p>
      )}
      {closed.length > 0 && (
        <p className="saved-closed">
          {pick(
            locale,
            `${closed.length} saved ${closed.length === 1 ? 'listing is' : 'listings are'} closed or no longer verified.`,
            `${closed.length} listing tersimpan sudah ditutup atau tidak lagi terverifikasi.`,
          )}{' '}
          <button
            type="button"
            className="text-button"
            onClick={() => setSaved(ids.filter((id) => !closed.includes(id)))}
          >
            {pick(locale, `Remove ${closed.length === 1 ? 'it' : 'them'}`, 'Hapus')}
          </button>
        </p>
      )}
    </main>
  )
}
