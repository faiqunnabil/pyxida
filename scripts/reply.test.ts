import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterContextProvider,
} from '@tanstack/react-router'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { Reply } from '../src/components/reply'

const rootRoute = createRootRoute()
const router = createRouter({
  routeTree: rootRoute.addChildren([createRoute({ getParentRoute: () => rootRoute, path: '/opportunity/$id' })]),
  history: createMemoryHistory(),
})
const render = (text: string) =>
  renderToStaticMarkup(
    createElement(
      RouterContextProvider,
      { router } as Parameters<typeof RouterContextProvider>[0],
      createElement(Reply, { text }),
    ),
  )

test('renders headings, lists, emphasis, and code from an assistant reply', () => {
  const html = render(
    '## Internships\n\n1. **Backend** intern\n2. Data intern\n   - remote\n\nUse `region=international`.\n\n```\nq=backend\n```',
  )
  assert.match(html, /<h3>Internships<\/h3>/)
  assert.match(
    html,
    /<ol[^>]*><li><strong>Backend<\/strong> intern<\/li><li>Data intern<ul><li>remote<\/li><\/ul><\/li><\/ol>/,
  )
  assert.match(html, /<code>region=international<\/code>/)
  assert.match(html, /<pre><code[^>]*>q=backend\n?<\/code><\/pre>/)
})

test('links only catalogue listings and never renders raw HTML or images', () => {
  const id = 'a'.repeat(24)
  const html = render(
    `[Intern](/opportunity/${id}) [Phish](https://evil.example/login) [JS](javascript:alert(1)) https://evil.example\n\n<img src=x onerror=alert(1)> <script>alert(1)</script>\n\n![tracker](https://evil.example/pixel.png)`,
  )
  assert.match(html, new RegExp(`<a [^>]*href="/opportunity/${id}"[^>]*>Intern</a>`))
  assert.equal(html.match(/<a /g)?.length, 1)
  assert.doesNotMatch(html, /<img|<script|javascript:/i)
  assert.match(html, /&lt;script&gt;/)
  assert.match(html, /Phish/)
  assert.match(html, /tracker/)
})
