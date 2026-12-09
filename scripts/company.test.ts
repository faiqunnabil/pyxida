import assert from 'node:assert/strict'
import { test } from 'node:test'
import { companySlug, toListing } from '../src/opportunity'

test('company slugs are stable lowercase ASCII', () => {
  assert.equal(companySlug('PT DIKSHA TEKNOLOGI INDONESIA'), 'pt-diksha-teknologi-indonesia')
  assert.equal(companySlug('Société Générale (Paris)'), 'societe-generale-paris')
  assert.equal(companySlug('  Tiket.com  '), 'tiket-com')
})

test('catalogue listings leave out evidence and links shown only on the listing page', () => {
  const listing = toListing({
    id: 'a'.repeat(24),
    category: 'internship',
    subtype: 'Internship',
    title: 'Intern',
    organization: 'Acme',
    location: 'Jakarta',
    region: 'indonesia',
    openToIndonesia: true,
    entryLevel: false,
    featured: false,
    field: 'software',
    workMode: null,
    description: 'Builds services.',
    deadline: null,
    verifiedAt: '2026-12-09T00:00:00Z',
    listingUrl: 'https://jobs.example.org/1',
    applicationUrl: 'https://jobs.example.org/1/apply',
    evidence: [],
    review: null,
    firstSeenAt: null,
  })
  assert.deepEqual(Object.keys(listing).sort(), [
    'category',
    'deadline',
    'description',
    'featured',
    'field',
    'firstSeenAt',
    'id',
    'location',
    'organization',
    'region',
    'subtype',
    'title',
    'workMode',
  ])
})
