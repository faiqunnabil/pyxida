import assert from 'node:assert/strict'
import { test } from 'node:test'
import registry from '../src/server/boards.json' with { type: 'json' }
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { jobSources, loadRegistry, registryCap, registrySources } from '../src/server/jobs'
import type { Crawler } from '../src/server/http'

test('registry boards become uniquely keyed sources and skip invalid or curated entries', () => {
  const sources = registrySources(
    [
      { ats: 'greenhouse', board: 'Acme', company: 'Acme', indonesia: false },
      { ats: 'greenhouse', board: 'acme', company: 'Acme again', indonesia: false },
      { ats: 'lever', board: 'NinjaVan', company: 'Ninja Van', indonesia: true },
      { ats: 'ashby', board: 'bad.slug', company: 'Bad', indonesia: false },
      { ats: 'workday', board: 'acme', company: 'Acme', indonesia: false },
      { ats: 'ashby', board: 'linear', company: 'Linear', indonesia: false },
    ],
    new Set(['ashby-linear']),
  )
  assert.deepEqual(
    sources.map((source) => source.key),
    ['lever-NinjaVan', 'greenhouse-acme'],
  )
})

test('registry sources keep only the capped number of candidates', async () => {
  const jobs = Array.from({ length: 9 }, (_, index) => ({
    id: index + 1,
    title: `Software Engineer Intern ${index + 1}`,
    absolute_url: `https://job-boards.greenhouse.io/acme/jobs/${index + 1}`,
    location: { name: 'Jakarta, Indonesia' },
  }))
  const crawler = {
    get: async (url: string) => ({ url: new URL(url), body: JSON.stringify({ jobs }) }),
  } as unknown as Crawler
  const [source] = registrySources([{ ats: 'greenhouse', board: 'acme', company: 'Acme', indonesia: true }], new Set())
  assert.equal((await source.discover(crawler)).length, registryCap)
})

test('Kalibrr company sources keep only rows from that employer', async () => {
  const row = (id: number, code: string) => ({
    id,
    name: 'Backend Developer',
    slug: `backend-developer-${id}`,
    tenure: 'Full time',
    visibility: 'public',
    apply_redirect_url: null,
    application_end_date: '2099-01-31T00:00:00Z',
    company: { code, name: code },
    google_location: { address_components: { city: 'Jakarta', country: 'Indonesia' } },
  })
  const crawler = {
    get: async (url: string) => ({
      url: new URL(url),
      body: JSON.stringify({ jobs: [row(1, 'pt-maju'), row(2, 'pt-lain')] }),
    }),
  } as unknown as Crawler
  const [source] = registrySources(
    [{ ats: 'kalibrr', board: 'pt-maju', company: 'PT Maju', indonesia: true }],
    new Set(),
  )
  assert.equal(source.key, 'kalibrr-pt-maju')
  assert.deepEqual(
    (await source.discover(crawler)).map((candidate) => candidate.key),
    ['kalibrr:1'],
  )
})

test('Workable, Recruitee and Teamtailor boards list jobs with their own listing and application pages', async () => {
  const bodies: Record<string, string> = {
    'apply.workable.com': JSON.stringify({
      name: 'Ajaib',
      jobs: [
        {
          title: 'Backend Engineer',
          shortcode: 'AB12CD34EF',
          city: 'Jakarta',
          country: 'Indonesia',
          employment_type: 'Full-time',
          telecommuting: true,
        },
        {
          title: 'Backend Engineer',
          shortcode: '../x',
          city: 'Jakarta',
          country: 'Indonesia',
          employment_type: 'Full-time',
        },
      ],
    }),
    'acme.recruitee.com': JSON.stringify({
      offers: [
        {
          title: 'Frontend Developer',
          status: 'published',
          careers_url: 'https://acme.recruitee.com/o/frontend-developer',
          careers_apply_url: 'https://acme.recruitee.com/o/frontend-developer/c/new',
          location: 'Bandung, Indonesia',
          employment_type_code: 'fulltime',
          hybrid: true,
        },
        {
          title: 'Frontend Developer',
          status: 'published',
          careers_url: 'https://elsewhere.example/o/frontend-developer',
          careers_apply_url: 'https://acme.recruitee.com/o/frontend-developer/c/new',
          location: 'Bandung, Indonesia',
          employment_type_code: 'fulltime',
        },
      ],
    }),
    'wiser.teamtailor.com': `<?xml version="1.0"?><rss xmlns:tt="https://teamtailor.com/locations"><channel><title>Wiser</title>
      <item><title>Software Engineer Intern</title><link>https://wiser.teamtailor.com/jobs/12-software-engineer</link>
      <remoteStatus>fully</remoteStatus><tt:locations><tt:location><tt:city>Jakarta</tt:city><tt:country>Indonesia</tt:country></tt:location></tt:locations>
      <tt:department>Engineering</tt:department></item></channel></rss>`,
  }
  const crawler = {
    get: async (url: string) => ({ url: new URL(url), body: bodies[new URL(url).hostname] }),
  } as unknown as Crawler
  const sources = registrySources(
    [
      { ats: 'workable', board: 'ajaib', company: 'Ajaib', indonesia: true },
      { ats: 'recruitee', board: 'acme', company: 'Acme', indonesia: true },
      { ats: 'teamtailor', board: 'wiser', company: 'Wiser', indonesia: true },
    ],
    new Set(),
  )
  const found = (await Promise.all(sources.map((source) => source.discover(crawler)))).flat()
  assert.deepEqual(
    found.map(({ key, listingUrl, location, workMode }) => ({ key, listingUrl, location, workMode })),
    [
      {
        key: 'recruitee-acme:/o/frontend-developer',
        listingUrl: 'https://acme.recruitee.com/o/frontend-developer',
        location: 'Bandung, Indonesia',
        workMode: 'hybrid',
      },
      {
        key: 'workable-ajaib:AB12CD34EF',
        listingUrl: 'https://apply.workable.com/ajaib/j/AB12CD34EF/',
        location: 'Jakarta, Indonesia',
        workMode: 'remote',
      },
      {
        key: 'teamtailor-wiser:/jobs/12-software-engineer',
        listingUrl: 'https://wiser.teamtailor.com/jobs/12-software-engineer',
        location: 'Jakarta, Indonesia',
        workMode: 'remote',
      },
    ],
  )
})

test('the committed registry is valid, large and free of duplicate sources', () => {
  const keys = jobSources().map((source) => source.key.toLowerCase())
  assert.equal(new Set(keys).size, keys.length)
  assert.ok(registry.length >= 1000, `registry has ${registry.length} boards`)
  assert.ok(registry.filter((board) => board.indonesia).length >= 25)
  assert.equal(registrySources(registry, new Set()).length, registry.length)
})

test('the worker prefers the registry the spider service wrote and falls back to the bundled one', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'pyxida-registry-'))
  try {
    const path = join(folder, 'boards.json')
    assert.equal(await loadRegistry(path), registry)
    await writeFile(path, '[]')
    assert.equal(await loadRegistry(path), registry)
    const fresh = [{ ats: 'ashby', board: 'acme', company: 'Acme', indonesia: false }]
    await writeFile(path, JSON.stringify(fresh))
    assert.deepEqual(await loadRegistry(path), fresh)
    await writeFile(path, '{not json')
    const logged = console.error
    console.error = () => undefined
    try {
      assert.equal(await loadRegistry(path), registry)
    } finally {
      console.error = logged
    }
  } finally {
    await rm(folder, { recursive: true, force: true })
  }
})
