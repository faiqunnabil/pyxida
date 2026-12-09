import { closeDatabase, database, replaceSource } from '../src/server/db'
import type { Opportunity } from '../src/opportunity'

if (!process.env.PGDATABASE?.endsWith('_e2e'))
  throw new Error('Refusing to seed: PGDATABASE must name a dedicated database ending in _e2e.')

const now = new Date()
const inDays = (days: number) => new Date(now.getTime() + days * 86_400_000).toISOString()
const evidence = (url: string): Opportunity['evidence'] => [
  { kind: 'discovery', label: 'Board', url: 'https://boards.example.org/acme' },
  { kind: 'listing', label: 'Listing', url },
  { kind: 'application', label: 'Application', url: `${url}/apply` },
  { kind: 'status', label: 'Status', url },
]
const base = {
  featured: false,
  workMode: null,
  verifiedAt: now.toISOString(),
  review: null,
  firstSeenAt: now.toISOString(),
} satisfies Partial<Opportunity>

const fixtures: Opportunity[] = [
  {
    ...base,
    id: 'a'.repeat(24),
    category: 'internship',
    subtype: 'Internship',
    title: 'Backend Engineering Intern',
    organization: 'Acme Robotics',
    location: 'Jakarta, Indonesia',
    region: 'indonesia',
    openToIndonesia: true,
    entryLevel: true,
    field: 'software',
    workMode: 'hybrid',
    description: 'Interns build and test the services behind Acme’s warehouse robots.',
    deadline: inDays(10),
    listingUrl: 'https://jobs.example.org/acme/backend-intern',
    applicationUrl: 'https://jobs.example.org/acme/backend-intern/apply',
    evidence: evidence('https://jobs.example.org/acme/backend-intern'),
  },
  {
    ...base,
    id: 'd'.repeat(24),
    category: 'internship',
    subtype: 'Internship',
    title: 'Backend Engineering Intern',
    organization: 'Acme Robotics',
    location: 'Jakarta, Indonesia',
    region: 'indonesia',
    openToIndonesia: true,
    entryLevel: true,
    field: 'software',
    workMode: 'hybrid',
    description: 'A second requisition for the same internship.',
    deadline: inDays(10),
    listingUrl: 'https://jobs.example.org/acme/backend-intern-2',
    applicationUrl: 'https://jobs.example.org/acme/backend-intern-2/apply',
    evidence: evidence('https://jobs.example.org/acme/backend-intern-2'),
  },
  {
    ...base,
    id: 'b'.repeat(24),
    category: 'full-time',
    subtype: 'Full-time job',
    title: 'Site Reliability Engineer',
    organization: 'Acme Robotics',
    location: 'Singapore',
    region: 'international',
    openToIndonesia: false,
    entryLevel: false,
    field: 'cloud-infrastructure',
    description: '',
    deadline: null,
    listingUrl: 'https://jobs.example.org/acme/sre',
    applicationUrl: 'https://jobs.example.org/acme/sre/apply',
    evidence: evidence('https://jobs.example.org/acme/sre'),
  },
  {
    ...base,
    id: 'e'.repeat(24),
    category: 'full-time',
    subtype: 'Full-time job',
    title: 'Platform Engineer',
    organization: 'Globex',
    location: 'Remote, Worldwide',
    region: 'international',
    openToIndonesia: true,
    entryLevel: true,
    field: 'cloud-infrastructure',
    workMode: 'remote',
    description: '',
    deadline: null,
    listingUrl: 'https://jobs.example.org/globex/platform',
    applicationUrl: 'https://jobs.example.org/globex/platform/apply',
    evidence: evidence('https://jobs.example.org/globex/platform'),
  },
  {
    ...base,
    id: '9'.repeat(24),
    category: 'full-time',
    subtype: 'Full-time job',
    title: 'Data Platform Engineer',
    organization: 'Initech',
    location: 'Remote - US',
    region: 'international',
    openToIndonesia: false,
    entryLevel: false,
    field: 'cloud-infrastructure',
    workMode: 'remote',
    description: '',
    deadline: null,
    listingUrl: 'https://jobs.example.org/initech/data',
    applicationUrl: 'https://jobs.example.org/initech/data/apply',
    evidence: evidence('https://jobs.example.org/initech/data'),
  },
  {
    ...base,
    id: 'c'.repeat(24),
    category: 'scholarship',
    subtype: 'Postgraduate scholarship',
    title: 'Nusantara Computing Scholarship',
    organization: 'Example Foundation',
    location: 'Indonesia',
    region: 'indonesia',
    openToIndonesia: true,
    entryLevel: false,
    field: null,
    description: 'Covers tuition for a master’s degree in computing.',
    deadline: inDays(2),
    listingUrl: 'https://foundation.example.org/scholarship',
    applicationUrl: 'https://foundation.example.org/scholarship/apply',
    evidence: evidence('https://foundation.example.org/scholarship'),
  },
]

const client = await database().connect()
try {
  await replaceSource(client, 'e2e-fixtures', fixtures)
  await client.query('INSERT INTO verification_runs (sources_ok, summary, started_at) VALUES (1, $1::jsonb, $2)', [
    JSON.stringify([
      { source: 'e2e-fixtures', status: 'ok', discovered: 3, verified: 3, rejected: {}, durationMs: 1200 },
    ]),
    new Date(now.getTime() - 60_000),
  ])
} finally {
  client.release()
  await closeDatabase()
}
