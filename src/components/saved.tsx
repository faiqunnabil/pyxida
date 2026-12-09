import { Bookmark, BookmarkCheck } from 'lucide-react'
import { useSyncExternalStore } from 'react'
import { useT } from '../i18n'

const storageKey = 'saved-listings'
const changed = 'saved-listings-changed'
const savedId = /^[a-f0-9]{24}$/

/** Parses stored ids, ignoring anything that is not a listing id. */
export function parseSaved(raw: string | null): string[] {
  try {
    const value: unknown = JSON.parse(raw ?? '[]')
    return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string' && savedId.test(id)) : []
  } catch {
    return []
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener('storage', onChange)
  window.addEventListener(changed, onChange)
  return () => {
    window.removeEventListener('storage', onChange)
    window.removeEventListener(changed, onChange)
  }
}

function snapshot() {
  try {
    return localStorage.getItem(storageKey) ?? '[]'
  } catch {
    return '[]'
  }
}

/** Ids of listings saved in this browser, newest first. */
export const useSaved = () => parseSaved(useSyncExternalStore(subscribe, snapshot, () => '[]'))

export function setSaved(ids: string[]) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(ids.slice(0, 100)))
  } catch {}
  window.dispatchEvent(new Event(changed))
}

export function SaveButton({ id, title, compact = false }: { id: string; title: string; compact?: boolean }) {
  const t = useT()
  const saved = useSaved()
  const isSaved = saved.includes(id)
  return (
    <button
      className={compact ? 'save-toggle' : 'button button-outline'}
      type="button"
      aria-pressed={isSaved}
      onClick={() => setSaved(isSaved ? saved.filter((entry) => entry !== id) : [id, ...saved])}
    >
      {isSaved ? <BookmarkCheck size={17} aria-hidden="true" /> : <Bookmark size={17} aria-hidden="true" />}
      {compact ? (
        <span className="sr-only">
          {t('Save')} {title}
        </span>
      ) : (
        t(isSaved ? 'Saved' : 'Save')
      )}
    </button>
  )
}
