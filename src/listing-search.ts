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
