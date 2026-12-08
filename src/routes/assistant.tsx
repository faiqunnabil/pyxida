import { createFileRoute, Link } from '@tanstack/react-router'
import { Send } from 'lucide-react'
import { useRef, useState } from 'react'
import type { FormEvent, KeyboardEvent, ReactNode } from 'react'
import type { AssistantInput } from '../assistant-input'
import { askAssistant } from '../catalog.functions'

export const Route = createFileRoute('/assistant')({
  head: () => ({ meta: [{ title: 'Ask Pyxida | Pyxida' }] }),
  component: Assistant,
})

type Turn = AssistantInput['messages'][number]

const suggestions = [
  'Remote software internships with a deadline this month',
  'Scholarships open to Indonesian students',
  'Networking competitions in Indonesia',
  'Cloud conferences with an open call for papers',
]

function inline(text: string, key: string): ReactNode[] {
  const parts: ReactNode[] = []
  const pattern = /\[([^\]]+)\]\(([^)\s]+)\)|\*\*([^*]+)\*\*/g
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
    else if (match[2].startsWith('https://'))
      parts.push(
        <a key={`${key}-${match.index}`} href={match[2]} target="_blank" rel="noopener noreferrer">
          {match[1]}
          <span className="sr-only"> in a new tab</span>
        </a>,
      )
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
      setTurns([...history, { role: 'assistant', content: 'The assistant could not answer. Try again in a moment.' }])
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
        Catalogue
      </Link>
      <h1>Ask Pyxida</h1>
      <p className="method-intro">
        Ask about the opportunities in the current catalogue. Answers come only from verified listings and link to each
        one. Check eligibility with the organizer before you apply.
      </p>
      <div className="chat-log" role="log" aria-live="polite" aria-busy={pending}>
        {turns.length === 0 && (
          <div className="chat-suggestions">
            <p>Try one of these:</p>
            <ul>
              {suggestions.map((suggestion) => (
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
            <p className="label">{turn.role === 'user' ? 'You' : 'Pyxida'}</p>
            {turn.role === 'user' ? <p>{turn.content}</p> : <RichText text={turn.content} />}
          </div>
        ))}
        {pending && (
          <div className="chat-turn chat-assistant">
            <p className="label">Pyxida</p>
            <p>Searching the catalogue…</p>
          </div>
        )}
      </div>
      <form className="chat-form" onSubmit={submit}>
        <label htmlFor="question" className="sr-only">
          Your question
        </label>
        <textarea
          id="question"
          ref={input}
          value={draft}
          maxLength={2_000}
          rows={2}
          placeholder="Ask about internships, scholarships, competitions…"
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={submitOnEnter}
        />
        <button type="submit" className="button button-primary" disabled={pending || !draft.trim()}>
          <Send size={17} aria-hidden="true" />
          <span>Send</span>
        </button>
      </form>
    </main>
  )
}
