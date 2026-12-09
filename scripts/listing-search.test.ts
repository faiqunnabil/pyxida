import assert from 'node:assert/strict'
import { test } from 'node:test'
import { listingSearch } from '../src/listing-search'

test('catalogue URL filters keep valid values and drop invalid ones', () => {
  assert.deepEqual(listingSearch.parse({ q: '  backend  ', region: 'indonesia', due: 7, sort: 'newest', limit: 30 }), {
    q: 'backend',
    region: 'indonesia',
    due: 7,
    sort: 'newest',
    limit: 30,
  })
  assert.deepEqual(
    listingSearch.parse({
      q: 'x'.repeat(201),
      region: 'mars',
      field: 'ai',
      mode: 'office',
      due: 3,
      sort: 'title',
      limit: 5000,
    }),
    {
      q: undefined,
      region: undefined,
      field: undefined,
      mode: undefined,
      due: undefined,
      sort: undefined,
      limit: undefined,
    },
  )
})
