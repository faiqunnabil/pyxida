import assert from 'node:assert/strict'
import { test } from 'node:test'
import { searchGroups } from '../src/server/search-terms'

test('expands Indonesian and English words into the same alternatives', () => {
  const [internship, backend] = searchGroups('Lowongan magang Back End')
  assert.ok(internship.includes('internship') && internship.includes('magang'))
  assert.ok(backend.includes('backend') && backend.includes('back-end'))
  assert.equal(searchGroups('lowongan magang back end').length, 2)
})

test('matches the longest phrase and keeps unknown words as they are', () => {
  const groups = searchGroups('keamanan siber jakarta')
  assert.ok(groups[0].includes('cybersecurity'))
  assert.deepEqual(groups[1], ['jakarta'])
  assert.ok(searchGroups('ui/ux designer')[0].includes('ui ux'))
})

test('leaves operator searches to full-text search and keeps searches made only of filler words', () => {
  assert.deepEqual(searchGroups('"site reliability" -senior'), [])
  assert.deepEqual(searchGroups('backend or frontend'), [])
  assert.deepEqual(searchGroups('lowongan kerja'), [['lowongan'], ['kerja']])
  assert.equal(searchGroups('a b c d e f g h i j').length, 8)
})
