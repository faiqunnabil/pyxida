import { createFileRoute } from '@tanstack/react-router'
import { siteUrl } from '../site'
import { seasonalProgrammes } from '../programmes'

export const Route = createFileRoute('/upcoming.ics')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url)
        const slug = url.searchParams.get('programme')
        const programmes = seasonalProgrammes.filter((programme) => !slug || programme.slug === slug)
        if (!programmes.length || !programmes.some((programme) => programme.usual))
          return new Response('Not found', { status: 404 })
        const { programmeCalendar } = await import('../server/syndication')
        return new Response(programmeCalendar(programmes, siteUrl(request)), {
          headers: {
            'Content-Type': 'text/calendar; charset=utf-8',
            'Content-Disposition': `${slug ? 'attachment' : 'inline'}; filename="pyxida-${slug ?? 'programmes'}.ics"`,
            'Cache-Control': 'public, max-age=3600',
          },
        })
      },
    },
  },
})
