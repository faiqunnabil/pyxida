import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { highlightMarkdown } from '../src/components/markdown-highlight'

const render = (text: string) => renderToStaticMarkup(createElement('div', null, highlightMarkdown(text)))
const textOf = (html: string) =>
  html
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, '&')

const sample =
  '## Magang\n- **remote** dan *hybrid*\n2. `backend` [link](/x)\n> catatan\n```\nkode <b>&</b>\n```\nbiasa_saja **tanpa tutup\n'

test('keeps every character of the question in the styled layer', () => {
  assert.equal(textOf(render(sample)), sample)
  for (const text of ['', '\n\n', '* ', '**', '```', 'a\n```\nb']) assert.equal(textOf(render(text)), text)
})

test('styles headings, list markers, inline code, emphasis, and fenced blocks', () => {
  const html = render(sample)
  assert.match(html, /<span class="md-heading">## Magang<\/span>/)
  assert.match(
    html,
    /<span class="md-marker">-<\/span> <span class="md-strong">\*\*remote\*\*<\/span> dan <span class="md-em">\*hybrid\*<\/span>/,
  )
  assert.match(
    html,
    /<span class="md-marker">2\.<\/span> <span class="md-code">`backend`<\/span> <span class="md-link">\[link\]\(\/x\)<\/span>/,
  )
  assert.match(html, /<span class="md-quote">&gt; catatan<\/span>/)
  assert.equal(html.match(/md-code-block/g)?.length, 3)
  assert.doesNotMatch(html, /md-em">_saja/)
})
