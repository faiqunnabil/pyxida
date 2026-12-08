import { createServerFn } from '@tanstack/react-start'

export const getCatalog = createServerFn({ method: 'GET' }).handler(async () => {
  const { readCatalog } = await import('./server/db')
  return readCatalog()
})

export const getVerificationOverview = createServerFn({ method: 'GET' }).handler(async () => {
  const { readVerificationOverview } = await import('./server/db')
  return readVerificationOverview()
})
