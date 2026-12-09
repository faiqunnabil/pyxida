import { createFileRoute } from '@tanstack/react-router'
import { feedSearch } from '../listing-search'
import { categoryInfo } from '../opportunity'

export const Route = createFileRoute('/calendar.ics')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url)
        const query = feedSearch(url.searchParams)
        const id = url.searchParams.get('id')
        if (!query.success || (id && !/^[a-f0-9]{24}$/.test(id))) return new Response('Not found', { status: 404 })
        const category = query.data.category
        const [{ readFeedItems }, { deadlineCalendar }] = await Promise.all([
          import('../server/db'),
          import('../server/syndication'),
        ])
        const items = (await readFeedItems(query.data, 'deadline')).filter((item) => !id || item.id === id)
        if (id && !items[0]?.deadline) return new Response('Not found', { status: 404 })
        const name = id ? `Pyxida: ${items[0].title}` : `Pyxida ${category ? categoryInfo[category].name : 'deadlines'}`
        return new Response(deadlineCalendar(items, url.origin, name), {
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
