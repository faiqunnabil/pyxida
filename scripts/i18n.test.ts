import assert from 'node:assert/strict'
import test from 'node:test'
import { localeOf, localeRewrite, translate } from '../src/i18n'

test('reads Indonesian only from a leading /id segment', () => {
  assert.equal(localeOf('/id'), 'id')
  assert.equal(localeOf('/id/internships?q=backend'), 'id')
  assert.equal(localeOf('/id?q=x'), 'id')
  assert.equal(localeOf('/'), 'en')
  assert.equal(localeOf('/idea'), 'en')
  assert.equal(localeOf('/internships/id'), 'en')
})

test('strips /id on the way in and adds it back to every link it builds', () => {
  const rewrite = localeRewrite()
  const read = (path: string) => rewrite.input({ url: new URL(path, 'http://x') }).pathname
  const link = (path: string) => rewrite.output({ url: new URL(path, 'http://x') }).pathname
  assert.equal(read('/id/opportunity/abc'), '/opportunity/abc')
  assert.equal(read('/id'), '/')
  assert.equal(link('/'), '/id')
  assert.equal(link('/saved'), '/id/saved')
  assert.equal(read('/saved'), '/saved')
  assert.equal(link('/saved'), '/id/saved', 'the first URL fixes the locale')
})

test('an English router leaves links alone', () => {
  const rewrite = localeRewrite()
  rewrite.input({ url: new URL('/internships', 'http://x') })
  assert.equal(rewrite.output({ url: new URL('/saved', 'http://x') }).pathname, '/saved')
})

test('translates known text and keeps unknown text in English', () => {
  assert.equal(translate('id', 'Internships'), 'Magang')
  assert.equal(translate('id', 'Some employer title'), 'Some employer title')
  assert.equal(translate('en', 'Internships'), 'Internships')
})
