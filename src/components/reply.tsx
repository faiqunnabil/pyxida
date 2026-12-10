import { Link } from '@tanstack/react-router'
import Markdown from 'markdown-to-jsx/react'
import type { MarkdownToJSX } from 'markdown-to-jsx/react'
import type { ReactNode } from 'react'

function ReplyLink({ href, children }: { href?: string; children?: ReactNode }) {
  const id = href?.match(/^\/opportunity\/([a-f0-9]{24})$/)?.[1]
  // Only catalogue links are rendered; listing text could steer the model toward other URLs.
  return id ? (
    <Link to="/opportunity/$id" params={{ id }}>
      {children}
    </Link>
  ) : (
    <>{children}</>
  )
}

const replyOptions: MarkdownToJSX.Options = {
  disableParsingRawHTML: true,
  disableAutoLink: true,
  forceBlock: true,
  slugify: () => '',
  overrides: {
    a: ReplyLink,
    img: ({ alt }: { alt?: string }) => <>{alt}</>,
    h1: { component: 'h3' },
    h2: { component: 'h3' },
    h3: { component: 'h4' },
    h4: { component: 'h4' },
    h5: { component: 'h4' },
    h6: { component: 'h4' },
    table: ({ children }: { children?: ReactNode }) => (
      <div className="table-scroll">
        <table>{children}</table>
      </div>
    ),
  },
}

/** Renders an assistant reply as Markdown, without raw HTML, images, or links outside the catalogue. */
export function Reply({ text }: { text: string }) {
  return <Markdown options={replyOptions}>{text}</Markdown>
}
