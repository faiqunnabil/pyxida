import { createFileRoute, Link } from '@tanstack/react-router'
import { Send } from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import type { FormEvent, KeyboardEvent } from 'react'
import type { AssistantInput } from '../assistant-input'
import { askAssistant } from '../catalog.functions'
import { highlightMarkdown } from '../components/markdown-highlight'
import { Reply } from '../components/reply'
import { translate, useLocale } from '../i18n'

export const Route = createFileRoute('/assistant')({
  head: ({ match }) => ({ meta: [{ title: `${translate(match.context.locale, 'Ask Pyxida')} | Pyxida` }] }),
  component: Assistant,
})

type Turn = AssistantInput['messages'][number]

const suggestions = {
  en: [
    'Remote software internships with a deadline this month',
    'Scholarships open to Indonesian students',
    'Networking competitions in Indonesia',
    'Cloud conferences with an open call for papers',
  ],
  id: [
    'Magang software remote yang tenggatnya bulan ini',
    'Beasiswa yang terbuka untuk mahasiswa Indonesia',
    'Kompetisi jaringan di Indonesia',
    'Konferensi cloud yang membuka call for papers',
  ],
}

function Assistant() {
  const [turns, setTurns] = useState<Turn[]>([])
  const [draft, setDraft] = useState('')
  const [pending, setPending] = useState(false)
  const input = useRef<HTMLTextAreaElement>(null)
  const mirror = useRef<HTMLDivElement>(null)
  const locale = useLocale()
  const t = (text: string) => translate(locale, text)

  useLayoutEffect(() => {
    const field = input.current
    if (!field) return
    field.style.height = 'auto'
    field.style.height = `${field.scrollHeight + field.offsetHeight - field.clientHeight}px`
    if (mirror.current) mirror.current.scrollTop = field.scrollTop
  }, [draft])

  function syncMirror() {
    if (mirror.current && input.current) mirror.current.scrollTop = input.current.scrollTop
  }

  async function send(question: string) {
    const content = question.trim().slice(0, 2_000)
    if (!content || pending) return
    const history = [...turns, { role: 'user' as const, content }].slice(-16)
    setTurns(history)
    setDraft('')
    setPending(true)
    try {
      const { reply } = await askAssistant({ data: { messages: history } })
      setTurns([...history, { role: 'assistant', content: t(reply) }])
    } catch {
      setTurns([
        ...history,
        { role: 'assistant', content: t('The assistant could not answer. Try again in a moment.') },
      ])
    } finally {
      setPending(false)
      input.current?.focus()
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    void send(draft)
  }

  function submitOnEnter(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault()
      void send(draft)
    }
  }

  return (
    <main className="wrap detail assistant-page" id="main" tabIndex={-1}>
      <Link className="breadcrumb" to="/">
        {t('Catalogue')}
      </Link>
      <h1>{t('Ask Pyxida')}</h1>
      <p className="method-intro">
        {t(
          'Ask about the opportunities in the current catalogue. Answers come only from verified listings and link to each one. Check eligibility with the organizer before you apply.',
        )}
      </p>
      <div className="chat-log" role="log" aria-live="polite" aria-busy={pending}>
        {turns.length === 0 && (
          <div className="chat-suggestions">
            <p>{t('Try one of these:')}</p>
            <ul>
              {suggestions[locale].map((suggestion) => (
                <li key={suggestion}>
                  <button type="button" className="button button-outline" onClick={() => void send(suggestion)}>
                    {suggestion}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        {turns.map((turn, index) => (
          <div key={index} className={`chat-turn chat-${turn.role}`}>
            <p className="label">{turn.role === 'user' ? t('You') : 'Pyxida'}</p>
            <Reply text={turn.content} />
          </div>
        ))}
        {pending && (
          <div className="chat-turn chat-assistant">
            <p className="label">Pyxida</p>
            <p>{t('Searching the catalogue…')}</p>
          </div>
        )}
      </div>
      <form className="chat-form" onSubmit={submit}>
        <label htmlFor="question" className="sr-only">
          {t('Your question')}
        </label>
        <div className="question-field">
          <div className="question-mirror" ref={mirror} aria-hidden="true">
            {highlightMarkdown(draft)}
            {'​'}
          </div>
          <textarea
            id="question"
            ref={input}
            value={draft}
            maxLength={2_000}
            rows={2}
            placeholder={t('Ask about internships, scholarships, competitions…')}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={submitOnEnter}
            onScroll={syncMirror}
          />
        </div>
        <button type="submit" className="button button-primary" disabled={pending || !draft.trim()}>
          <Send size={17} aria-hidden="true" />
          <span>{t('Send')}</span>
        </button>
      </form>
    </main>
  )
}
