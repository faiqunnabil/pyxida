import { createFileRoute, Link } from '@tanstack/react-router'
import { CalendarDays } from 'lucide-react'
import { useEffect, useState } from 'react'
import { getSavedListings } from '../catalog.functions'
import { ResultItem } from '../components/catalog'
import { setSaved, useSaved } from '../components/saved'
import type { Listing } from '../opportunity'
import { sitePath } from '../site'

export const Route = createFileRoute('/saved')({
  head: () => ({ meta: [{ title: 'Saved listings | Pyxida' }] }),
  component: Saved,
})

function Saved() {
  const ids = useSaved()
  const key = ids.join(',')
  const [items, setItems] = useState<Listing[] | null>(null)
  const [now] = useState(() => Date.now())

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
      <p className="label">Saved in this browser</p>
      <h1>Saved listings</h1>
      {items === null ? (
        <p aria-live="polite">Loading saved listings…</p>
      ) : items.length ? (
        <>
          <p className="saved-actions">
            {items.length} open {items.length === 1 ? 'listing' : 'listings'}.
            {withDeadline.length > 0 && (
              <a
                className="button button-outline"
                href={sitePath(`/calendar.ics?ids=${withDeadline.map((item) => item.id).join(',')}`)}
              >
                <CalendarDays size={17} aria-hidden="true" />
                Add saved deadlines to calendar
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
          Nothing saved yet. Use the bookmark button on any listing to keep it here.{' '}
          <Link to="/">Browse opportunities</Link>
        </p>
      )}
      {closed.length > 0 && (
        <p className="saved-closed">
          {closed.length} saved {closed.length === 1 ? 'listing is' : 'listings are'} closed or no longer verified.{' '}
          <button
            type="button"
            className="text-button"
            onClick={() => setSaved(ids.filter((id) => !closed.includes(id)))}
          >
            Remove {closed.length === 1 ? 'it' : 'them'}
          </button>
        </p>
      )}
    </main>
  )
}
