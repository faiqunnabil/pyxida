import { z } from 'zod'
import { categories, fields, workModes } from './opportunity'

export const pageSize = 15
export const deadlineWindows = { 7: 'Closing within 7 days', 30: 'Closing within 30 days' } as const

/** Catalogue filters as they appear in the page URL. Invalid values fall back to the default. */
export const listingSearch = z.object({
  q: z.string().trim().max(200).optional().catch(undefined),
  region: z.enum(['indonesia', 'international']).optional().catch(undefined),
  field: z.enum(fields).optional().catch(undefined),
  mode: z
    .enum([...workModes, 'remote-indonesia'])
    .optional()
    .catch(undefined),
  level: z.enum(['entry']).optional().catch(undefined),
  due: z
    .union([z.literal(7), z.literal(30)])
    .optional()
    .catch(undefined),
  sort: z.enum(['deadline', 'newest']).optional().catch(undefined),
  limit: z.number().int().min(pageSize).max(300).optional().catch(undefined),
})

export type ListingSearch = z.infer<typeof listingSearch>

export const listingQuery = listingSearch.extend({ category: z.enum(categories).optional() })

export type ListingQuery = z.infer<typeof listingQuery>

const filterKeys = ['q', 'region', 'field', 'mode', 'level', 'due'] as const

/** Feed URL filters, parsed like the catalogue page; only an unknown category fails. */
export const feedSearch = (params: URLSearchParams) =>
  listingQuery.safeParse({
    ...Object.fromEntries(filterKeys.map((key) => [key, params.get(key) ?? undefined])),
    due: params.has('due') ? Number(params.get('due')) : undefined,
    category: params.get('category') ?? undefined,
  })

export const isFiltered = (search: ListingSearch) => filterKeys.some((key) => search[key] !== undefined)

/** Query string that carries the current filters to the RSS and calendar feeds. */
export function feedQuery(search: ListingSearch, category?: string) {
  const params = new URLSearchParams()
  if (category) params.set('category', category)
  for (const key of filterKeys) if (search[key] !== undefined) params.set(key, String(search[key]))
  const query = params.toString()
  return query ? `?${query}` : ''
}
