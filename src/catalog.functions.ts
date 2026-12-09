import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { assistantInput } from './assistant-input'
import { listingQuery } from './listing-search'
import { companySlug, toListing } from './opportunity'

export const getListings = createServerFn({ method: 'GET' })
  .validator(listingQuery)
  .handler(async ({ data }) => {
    const { searchListings } = await import('./server/db')
    return searchListings(data)
  })

export const getOpportunity = createServerFn({ method: 'GET' })
  .validator(z.object({ id: z.string().regex(/^[a-f0-9]{24}$/) }))
  .handler(async ({ data }) => {
    const { readCatalog } = await import('./server/db')
    return (await readCatalog()).items.find((item) => item.id === data.id) ?? null
  })

export const getOpenProgrammes = createServerFn({ method: 'GET' }).handler(async () => {
  const [{ searchListings }, { seasonalProgrammes }] = await Promise.all([
    import('./server/db'),
    import('./programmes'),
  ])
  const open = await Promise.all(
    seasonalProgrammes.map(async ({ slug, query }) => {
      const [listing] = (await searchListings({ q: query, limit: 1 })).items
      return [slug, listing ? { id: listing.id, title: listing.title } : null] as const
    }),
  )
  return Object.fromEntries(open)
})

export const getSimilar = createServerFn({ method: 'GET' })
  .validator(z.object({ id: z.string().regex(/^[a-f0-9]{24}$/) }))
  .handler(async ({ data }) => {
    const { readSimilar } = await import('./server/db')
    return readSimilar(data.id)
  })

export const getSavedListings = createServerFn({ method: 'GET' })
  .validator(z.object({ ids: z.array(z.string().regex(/^[a-f0-9]{24}$/)).max(100) }))
  .handler(async ({ data }) => {
    const { readListingsById } = await import('./server/db')
    return readListingsById(data.ids)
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
    const [{ answerQuestion, databaseSearch }, { readCatalog }] = await Promise.all([
      import('./server/assistant'),
      import('./server/db'),
    ])
    return answerQuestion(data.messages, (await readCatalog()).items, { search: (input) => databaseSearch(input) })
  })
