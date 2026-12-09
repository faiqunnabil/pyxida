import assert from 'node:assert/strict'
import { test } from 'node:test'
import { siteUrl } from '../src/site'

test('feeds link to PUBLIC_URL, path included, and fall back to the request origin', () => {
  const request = new Request('http://127.0.0.1:3000/feed.xml')
  assert.equal(siteUrl(request, 'https://ablebil.bccdev.id/pyxida/'), 'https://ablebil.bccdev.id/pyxida')
  assert.equal(siteUrl(request, 'https://pyxida.example'), 'https://pyxida.example')
  assert.equal(siteUrl(request, ''), 'http://127.0.0.1:3000')
  assert.equal(siteUrl(request, 'javascript:alert(1)'), 'http://127.0.0.1:3000')
  assert.equal(siteUrl(request, 'https://pyxida.example/?x=1'), 'http://127.0.0.1:3000')
})
