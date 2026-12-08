import { createFileRoute, redirect } from '@tanstack/react-router'

export const Route = createFileRoute('/peluang/$id')({
  beforeLoad: ({ params }) => {
    throw redirect({ to: '/opportunity/$id', params, statusCode: 308 })
  },
})
