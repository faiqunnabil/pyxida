import assert from 'node:assert/strict'
import { test } from 'node:test'
import { feedQuery, feedSearch, listingSearch } from '../src/listing-search'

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

test('feed links carry the catalogue filters and feeds read them back', () => {
  const query = feedQuery(
    { q: 'backend', region: 'indonesia', level: 'entry', due: 7, sort: 'newest', limit: 30 },
    'full-time',
  )
  assert.equal(query, '?category=full-time&q=backend&region=indonesia&level=entry&due=7')
  const parsed = feedSearch(new URLSearchParams(query))
  assert.ok(parsed.success)
  assert.deepEqual(
    { ...parsed.data },
    {
      category: 'full-time',
      q: 'backend',
      region: 'indonesia',
      level: 'entry',
      due: 7,
      field: undefined,
      mode: undefined,
    },
  )
  assert.equal(feedQuery({}), '')
  assert.equal(feedSearch(new URLSearchParams('category=nope')).success, false)
  assert.ok(feedSearch(new URLSearchParams('region=mars&due=abc')).success)
})
