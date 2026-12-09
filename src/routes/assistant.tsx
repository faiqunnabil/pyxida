import { createFileRoute, Link } from '@tanstack/react-router'
import { Send } from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import type { FormEvent, KeyboardEvent, ReactNode } from 'react'
import type { AssistantInput } from '../assistant-input'
import { askAssistant } from '../catalog.functions'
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

function inline(text: string, key: string): ReactNode[] {
  const parts: ReactNode[] = []
  const pattern = /\[([^\]]+)\]\(\s*([^)\s]+)\s*\)|\*\*([^*]+)\*\*/g
  let last = 0
  for (const match of text.matchAll(pattern)) {
    parts.push(text.slice(last, match.index))
    const id = match[2]?.match(/^\/opportunity\/([a-f0-9]{24})$/)?.[1]
    if (match[3]) parts.push(<strong key={`${key}-${match.index}`}>{match[3]}</strong>)
    else if (id)
      parts.push(
        <Link key={`${key}-${match.index}`} to="/opportunity/$id" params={{ id }}>
          {match[1]}
        </Link>,
      )
    // Only catalogue links are rendered; listing text could steer the model toward other URLs.
    else parts.push(match[1])
    last = match.index + match[0].length
  }
  parts.push(text.slice(last))
  return parts
}

function RichText({ text }: { text: string }) {
  const blocks: ReactNode[] = []
  let items: string[] = []
  const flush = () => {
    if (items.length)
      blocks.push(
        <ul key={`list-${blocks.length}`}>
          {items.map((item, index) => (
            <li key={index}>{inline(item, `item-${blocks.length}-${index}`)}</li>
          ))}
        </ul>,
      )
    items = []
  }
  for (const line of text.split('\n').map((value) => value.trim())) {
    const item = line.match(/^(?:[-*]|\d+\.)\s+(.*)$/)?.[1]
    if (item) items.push(item)
    else {
      flush()
      if (line)
        blocks.push(<p key={`p-${blocks.length}`}>{inline(line.replace(/^#+\s*/, ''), `p-${blocks.length}`)}</p>)
    }
  }
  flush()
  return <>{blocks}</>
}

function Assistant() {
  const [turns, setTurns] = useState<Turn[]>([])
  const [draft, setDraft] = useState('')
  const [pending, setPending] = useState(false)
  const input = useRef<HTMLTextAreaElement>(null)
  const locale = useLocale()
  const t = (text: string) => translate(locale, text)

  useLayoutEffect(() => {
    const field = input.current
    if (!field) return
    field.style.height = 'auto'
    field.style.height = `${field.scrollHeight + field.offsetHeight - field.clientHeight}px`
  }, [draft])

  async function send(question: string) {
    const content = question.trim().slice(0, 2_000)
    if (!content || pending) return
    const history = [...turns, { role: 'user' as const, content }].slice(-16)
    setTurns(history)
    setDraft('')
    setPending(true)
    try {
      const { reply } = await askAssistant({ data: { messages: history } })
      setTurns([...history, { role: 'assistant', content: reply }])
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
            {turn.role === 'user' ? <p>{turn.content}</p> : <RichText text={turn.content} />}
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
        <textarea
          id="question"
          ref={input}
          value={draft}
          maxLength={2_000}
          rows={2}
          placeholder={t('Ask about internships, scholarships, competitions…')}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={submitOnEnter}
        />
        <button type="submit" className="button button-primary" disabled={pending || !draft.trim()}>
          <Send size={17} aria-hidden="true" />
          <span>{t('Send')}</span>
        </button>
      </form>
    </main>
  )
}
