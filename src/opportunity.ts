export const categories = [
  'internship',
  'full-time',
  'contract',
  'conference',
  'exchange',
  'scholarship',
  'fellowship',
  'workshop',
  'competition',
  'other',
] as const
export type Category = (typeof categories)[number]
export type Region = 'indonesia' | 'international'
export const fields = [
  'software',
  'mobile',
  'cloud-infrastructure',
  'networking',
  'iot',
  'ui-ux',
  'product',
  '2d-art',
] as const
export type Field = (typeof fields)[number]
export const workModes = ['onsite', 'remote', 'hybrid'] as const
export type WorkMode = (typeof workModes)[number]

export const fieldInfo = {
  software: 'Software Engineering',
  mobile: 'Mobile Development',
  'cloud-infrastructure': 'Cloud & Infrastructure',
  networking: 'Networking',
  iot: 'IoT',
  'ui-ux': 'UI/UX Design',
  product: 'Product & Project Management',
  '2d-art': '2D Art',
} satisfies Record<Field, string>

export const workModeInfo = {
  onsite: { name: 'On-site', detail: 'Work from an office or designated site' },
  remote: { name: 'Remote', detail: 'Work away from the office' },
  hybrid: { name: 'Hybrid', detail: 'Split time between on-site and remote work' },
} satisfies Record<WorkMode, { name: string; detail: string }>

export const categoryInfo = {
  internship: {
    name: 'Internships',
    group: 'Featured employers',
    blurb: 'Find internships in technology and 2D art from employers in Indonesia and abroad.',
  },
  'full-time': {
    name: 'Full-time Jobs',
    group: 'Featured employers',
    blurb: 'Browse full-time roles in technology and 2D art, including on-site, remote, and hybrid positions.',
  },
  contract: {
    name: 'Contract Jobs',
    group: 'Featured employers',
    blurb: 'Find fixed-term and freelance roles that employers list as contract work.',
  },
  conference: {
    name: 'Conferences',
    group: 'Featured organizers',
    blurb: 'Find technology conferences, attendee registration, and calls for papers or presentations.',
  },
  exchange: {
    name: 'Student Exchanges',
    group: 'Featured universities',
    blurb: 'Find student exchanges in Indonesia and abroad, with links to eligibility and application details.',
  },
  scholarship: {
    name: 'Scholarships',
    group: 'Featured scholarship providers',
    blurb: 'Find funding for study and check eligibility and deadlines on the provider’s website.',
  },
  fellowship: {
    name: 'Fellowships',
    group: 'Featured fellowship providers',
    blurb: 'Find fellowships for research, practical projects, or professional development.',
  },
  workshop: {
    name: 'Workshops',
    group: 'Featured workshop organizers',
    blurb: 'Find hands-on training, short courses, and workshops with registration details.',
  },
  competition: {
    name: 'Competitions',
    group: 'Featured organizers',
    blurb: 'Find programming contests, hackathons, and networking competitions in Indonesia and abroad.',
  },
  other: {
    name: 'Other Opportunities',
    group: 'Featured organizers',
    blurb: 'Find research calls, student programs, and other opportunities with an application process.',
  },
} satisfies Record<Category, { name: string; group: string; blurb: string }>

export const newForHours = 48
export const isNew = (item: Pick<Opportunity, 'firstSeenAt'>, now = Date.now()) =>
  item.firstSeenAt !== null && now - Date.parse(item.firstSeenAt) < newForHours * 3_600_000

export const regionInfo = { indonesia: 'Indonesia', international: 'International' } satisfies Record<Region, string>

export const sectionUrls = {
  internship: 'internships',
  'full-time': 'full-time-jobs',
  contract: 'contract-jobs',
  conference: 'conferences',
  exchange: 'student-exchanges',
  scholarship: 'scholarships',
  fellowship: 'fellowships',
  workshop: 'workshops',
  competition: 'competitions',
  other: 'other-opportunities',
} satisfies Record<Category, string>

export const jobLabels = { internship: 'Internship', 'full-time': 'Full-time', contract: 'Contract' } as const

export type Evidence = {
  kind: 'discovery' | 'listing' | 'application' | 'status'
  label: string
  url: string
}

export function evidenceLabel(kind: Evidence['kind'], hasDeadline: boolean) {
  switch (kind) {
    case 'discovery':
      return 'Reviewed source or directory'
    case 'listing':
      return 'Matching official listing'
    case 'application':
      return 'Official application page responded'
    case 'status':
      return hasDeadline ? 'Deadline was open at the time of the check' : 'Published on the active recruitment board'
  }
}

export type Review = { model: string; checkedAt: string; notes: string[] }

export type Opportunity = {
  id: string
  category: Category
  subtype: string
  title: string
  organization: string
  location: string
  region: Region
  featured: boolean
  field: Field | null
  workMode: WorkMode | null
  /** A role based in Indonesia, or a remote role that accepts candidates living there. */
  openToIndonesia: boolean
  /** An internship or a job that suits a fresh graduate. */
  entryLevel: boolean
  description: string
  deadline: string | null
  verifiedAt: string
  listingUrl: string
  applicationUrl: string
  evidence: Evidence[]
  review: Review | null
  firstSeenAt: string | null
}

export type Catalog = { items: Opportunity[]; sourceCount: number; lastRun: string | null; available: boolean }

/** A catalogue entry without the evidence and links that only the listing page shows. */
export type Listing = Omit<
  Opportunity,
  'evidence' | 'review' | 'listingUrl' | 'applicationUrl' | 'verifiedAt' | 'openToIndonesia' | 'entryLevel'
>

export const toListing = ({
  evidence: _evidence,
  review: _review,
  listingUrl: _listingUrl,
  applicationUrl: _applicationUrl,
  verifiedAt: _verifiedAt,
  openToIndonesia: _openToIndonesia,
  entryLevel: _entryLevel,
  ...listing
}: Opportunity): Listing => listing

export type VerificationOverview = {
  intervalMinutes: number
  lastRun: {
    finishedAt: string
    checked: number
    responded: number
    discovered: number
    verified: number
    durationMinutes: number | null
    slowestSources: { source: string; seconds: number }[]
  } | null
  quietSources: { source: string; runs: number; reason: string | null }[]
}

export function isJobCategory(category: Category) {
  return category === 'internship' || category === 'full-time' || category === 'contract'
}

/** URL slug for an organization's page: lowercase ASCII words joined by hyphens. */
export function companySlug(name: string) {
  return name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100)
}
