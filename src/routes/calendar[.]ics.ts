import { createFileRoute } from '@tanstack/react-router'
import { categories, categoryInfo } from '../opportunity'

export const Route = createFileRoute('/calendar.ics')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url)
        const requested = url.searchParams.get('category')
        const id = url.searchParams.get('id')
        const category = categories.find((item) => item === requested)
        if ((requested && !category) || (id && !/^[a-f0-9]{24}$/.test(id)))
          return new Response('Not found', { status: 404 })
        const [{ readCatalog }, { deadlineCalendar }] = await Promise.all([
          import('../server/db'),
          import('../server/syndication'),
        ])
        const items = (await readCatalog()).items.filter(
          (item) => (!category || item.category === category) && (!id || item.id === id),
        )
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
