import { createFileRoute } from '@tanstack/react-router'
import { siteUrl } from '../site'
import { feedSearch } from '../listing-search'

export const Route = createFileRoute('/feed.xml')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url)
        const query = feedSearch(url.searchParams)
        if (!query.success) return new Response('Unknown category', { status: 404 })
        const [{ readFeedItems }, { rssFeed }] = await Promise.all([
          import('../server/db'),
          import('../server/syndication'),
        ])
        const items = await readFeedItems(query.data, 'newest')
        return new Response(rssFeed(items, siteUrl(request), query.data.category), {
          headers: { 'Content-Type': 'application/rss+xml; charset=utf-8', 'Cache-Control': 'public, max-age=900' },
        })
      },
    },
  },
})
