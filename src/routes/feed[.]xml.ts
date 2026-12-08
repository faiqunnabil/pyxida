import { createFileRoute } from '@tanstack/react-router'
import { categories } from '../opportunity'

export const Route = createFileRoute('/feed.xml')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url)
        const requested = url.searchParams.get('category')
        const category = categories.find((item) => item === requested)
        if (requested && !category) return new Response('Unknown category', { status: 404 })
        const [{ readCatalog }, { rssFeed }] = await Promise.all([
          import('../server/db'),
          import('../server/syndication'),
        ])
        const items = (await readCatalog()).items.filter((item) => !category || item.category === category)
        return new Response(rssFeed(items, url.origin, category), {
          headers: { 'Content-Type': 'application/rss+xml; charset=utf-8', 'Cache-Control': 'public, max-age=900' },
        })
      },
    },
  },
})
