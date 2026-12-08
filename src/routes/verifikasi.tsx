import { createFileRoute, redirect } from '@tanstack/react-router'

export const Route = createFileRoute('/verifikasi')({
  beforeLoad: () => {
    throw redirect({ to: '/verification', statusCode: 308 })
  },
})
