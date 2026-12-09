import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseSaved } from '../src/components/saved'

test('saved listings keep only well-formed ids from storage', () => {
  assert.deepEqual(parseSaved(JSON.stringify(['a'.repeat(24), 'nope', 7, 'b'.repeat(24)])), [
    'a'.repeat(24),
    'b'.repeat(24),
  ])
  assert.deepEqual(parseSaved('{"a":1}'), [])
  assert.deepEqual(parseSaved('not json'), [])
  assert.deepEqual(parseSaved(null), [])
})
