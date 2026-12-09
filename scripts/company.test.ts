import assert from 'node:assert/strict'
import { test } from 'node:test'
import { companySlug } from '../src/opportunity'

test('company slugs are stable lowercase ASCII', () => {
  assert.equal(companySlug('PT DIKSHA TEKNOLOGI INDONESIA'), 'pt-diksha-teknologi-indonesia')
  assert.equal(companySlug('Société Générale (Paris)'), 'societe-generale-paris')
  assert.equal(companySlug('  Tiket.com  '), 'tiket-com')
})
