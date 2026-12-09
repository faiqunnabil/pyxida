import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { assistantInput } from './assistant-input'
import { companySlug, toListing, type ListingCatalog } from './opportunity'

export const getCatalog = createServerFn({ method: 'GET' }).handler(async (): Promise<ListingCatalog> => {
  const { readCatalog } = await import('./server/db')
  const catalog = await readCatalog()
  return { ...catalog, items: catalog.items.map(toListing) }
})

export const getOpportunity = createServerFn({ method: 'GET' })
  .validator(z.object({ id: z.string().regex(/^[a-f0-9]{24}$/) }))
  .handler(async ({ data }) => {
    const { readCatalog } = await import('./server/db')
    return (await readCatalog()).items.find((item) => item.id === data.id) ?? null
  })

export const getCompany = createServerFn({ method: 'GET' })
  .validator(z.object({ slug: z.string().regex(/^[a-z0-9-]{1,100}$/) }))
  .handler(async ({ data }) => {
    const { readCatalog } = await import('./server/db')
    const items = (await readCatalog()).items
      .filter((item) => companySlug(item.organization) === data.slug)
      .map(toListing)
    return items.length ? { organization: items[0].organization, items } : null
  })

export const getVerificationOverview = createServerFn({ method: 'GET' }).handler(async () => {
  const { readVerificationOverview } = await import('./server/db')
  return readVerificationOverview()
})

export const askAssistant = createServerFn({ method: 'POST' })
  .validator(assistantInput)
  .handler(async ({ data }) => {
    const [{ answerQuestion }, { readCatalog }] = await Promise.all([
      import('./server/assistant'),
      import('./server/db'),
    ])
    return answerQuestion(data.messages, (await readCatalog()).items)
  })
