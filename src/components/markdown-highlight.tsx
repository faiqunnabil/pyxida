import { Fragment } from 'react'
import type { ReactNode } from 'react'

const fence = /^\s*(```|~~~)/
const inlinePattern =
  /(`[^`\n]+`)|(\*\*[^*\n]+\*\*|__[^_\n]+__)|(\*[^*\s][^*\n]*\*|_[^_\s][^_\n]*_)|(\[[^\]\n]+\]\([^)\n]+\))/g
const inlineClasses = ['md-code', 'md-strong', 'md-em', 'md-link']

function inline(line: string, key: string): ReactNode[] {
  const parts: ReactNode[] = []
  let last = 0
  for (const match of line.matchAll(inlinePattern)) {
    parts.push(line.slice(last, match.index))
    parts.push(
      <span key={`${key}-${match.index}`} className={inlineClasses[match.slice(1).findIndex(Boolean)]}>
        {match[0]}
      </span>,
    )
    last = match.index + match[0].length
  }
  parts.push(line.slice(last))
  return parts
}

/** Wraps Markdown syntax in spans without changing a single character, so the result can sit exactly behind a textarea. */
export function highlightMarkdown(text: string): ReactNode[] {
  let fenced = false
  return text.split('\n').map((line, index) => {
    const key = `line-${index}`
    let content: ReactNode
    if (fence.test(line) || fenced) {
      if (fence.test(line)) fenced = !fenced
      content = <span className="md-code-block">{line}</span>
    } else if (/^#{1,6}\s/.test(line)) content = <span className="md-heading">{line}</span>
    else if (/^\s*>/.test(line)) content = <span className="md-quote">{line}</span>
    else {
      const list = line.match(/^(\s*)([-*+]|\d+[.)])(\s.*)$/)
      content = list ? (
        <>
          {list[1]}
          <span className="md-marker">{list[2]}</span>
          {inline(list[3], key)}
        </>
      ) : (
        inline(line, key)
      )
    }
    return (
      <Fragment key={key}>
        {index > 0 && '\n'}
        {content}
      </Fragment>
    )
  })
}
