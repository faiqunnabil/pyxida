import { createFileRoute } from '@tanstack/react-router'
import { siteUrl } from '../site'
import { feedSearch } from '../listing-search'
import { categoryInfo } from '../opportunity'

export const Route = createFileRoute('/calendar.ics')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url)
        const query = feedSearch(url.searchParams)
        const id = url.searchParams.get('id')
        const ids = url.searchParams.get('ids')?.split(',')
        if (
          !query.success ||
          (id && !/^[a-f0-9]{24}$/.test(id)) ||
          (ids && (ids.length > 100 || !ids.every((entry) => /^[a-f0-9]{24}$/.test(entry))))
        )
          return new Response('Not found', { status: 404 })
        const category = query.data.category
        const [{ readFeedItems }, { deadlineCalendar }] = await Promise.all([
          import('../server/db'),
          import('../server/syndication'),
        ])
        const items = (await readFeedItems(query.data, 'deadline')).filter(
          (item) => (!id || item.id === id) && (!ids || ids.includes(item.id)),
        )
        if (id && !items[0]?.deadline) return new Response('Not found', { status: 404 })
        const name = id
          ? `Pyxida: ${items[0].title}`
          : ids
            ? 'Pyxida saved listings'
            : `Pyxida ${category ? categoryInfo[category].name : 'deadlines'}`
        return new Response(deadlineCalendar(items, siteUrl(request), name), {
          headers: {
            'Content-Type': 'text/calendar; charset=utf-8',
            'Content-Disposition': `${id ? 'attachment' : 'inline'}; filename="pyxida${id ? `-${id}` : ''}.ics"`,
            'Cache-Control': 'public, max-age=900',
          },
        })
      },
    },
  },
})
