import type { Category, Field, WorkMode } from '../opportunity'

const excluded =
  /\b(?:artificial intelligence|machine learning|deep learning|llm|generative ai|genai|ai|mlops|data scien\w*|data engineer\w*|computer vision|nlp|prompt engineer\w*|3d artist|character rigg\w*)\b/i

const fieldPatterns: Array<[Field, RegExp]> = [
  [
    '2d-art',
    /\b(?:2d\s*(?:artist|art|illustrator|animator)|(?:concept|sprite|pixel|texture) artist|sprite art|pixel art|2d animation)\b/i,
  ],
  [
    'ui-ux',
    /\b(?:ui\s*(?:[/&_–-]+\s*|and\s+)ux|ux|ui designer|user experience|user interface design\w*|product design\w*|interaction design\w*|ux research\w*|ux writer|desainer ui)\b/i,
  ],
  [
    'product',
    /\b(?:product (?:manager|owner|management|lead)|(?:technical|it|software|digital|platform) (?:project|program|programme) manager|technical program(?:me)? manager|scrum master|manajer produk)\b/i,
  ],
  [
    'mobile',
    /\b(?:(?:mobile|android|ios|flutter|react native|kotlin|swift) (?:develop\w*|engineer\w*|programmer\w*)|mobile app(?:lication)? develop\w*)\b/i,
  ],
  [
    'iot',
    /\b(?:internet of things|iiot|iot|embedded (?:software|systems?|engineer\w*|firmware)|firmware engineer\w*)\b/i,
  ],
  [
    'networking',
    /\b(?:networks?|networking|routing and switching|telecommunication networks?|network engineering|network operations)\b/i,
  ],
  [
    'cloud-infrastructure',
    /\b(?:devops|devsecops|cloud(?:[- ]native| computing| engineer\w*| infrastructure| platform| architecture| operations| security)?|infrastructure|site reliability|sre|platform engineer\w*|kubernetes|container orchestration|system administrator|sysadmin|linux administrator)\b/i,
  ],
  [
    'software',
    /\b(?:software (?:engineer\w*|develop\w*|programmer\w*|architecture|testing)|backend|back[- ]end|frontend|front[- ]end|full[- ]?stack|web develop\w*|web engineer\w*|programmer|(?:mobile|android|ios|flutter|react native) (?:develop\w*|engineer\w*)|(?:qa|quality assurance|test|test automation) engineer\w*|sdet|(?:qa|software|automation|manual|mobile|web) tester|tester automation|rekayasa perangkat lunak|pengembang perangkat lunak)\b/i,
  ],
]

export function classifyField(title: string, specialization = ''): Field | null {
  if (excluded.test(`${title} ${specialization}`)) return null
  for (const input of [title, specialization]) {
    const field = fieldPatterns.find(([, pattern]) => pattern.test(input))?.[0]
    if (field) return field
  }
  // A plain "Project Manager" title counts only when the employer files it under a technology team.
  if (
    /\bproject manager\b/i.test(title) &&
    /\b(?:engineering|technology|tech|it|software|digital|product)\b/i.test(specialization)
  )
    return 'product'
  return null
}

export function classifyEmployment(
  title: string,
  employment = '',
): Extract<Category, 'internship' | 'full-time' | 'contract'> | null {
  const source = `${title} ${employment.replace(/([a-z])([A-Z])/g, '$1 $2')}`
  if (/\b(?:intern(?:ships?)?|magang|prac\w+ kerja)\b/i.test(source)) return 'internship'
  if (/\b(?:contract(?:or|ual)?|fixed[- ]term|freelance|temporary|pkwt|kontrak)\b/i.test(source)) return 'contract'
  if (/\b(?:full[- ]?time|permanent|pkwtt|purna[- ]?waktu)\b/i.test(source)) return 'full-time'
  return null
}

export function classifyWorkMode(structured: string, location: string, title: string): WorkMode | null {
  const normalize = (value: string) => value.trim().toLowerCase().replace(/[-_]/g, ' ')
  const matches = (value: string): WorkMode[] => {
    const mode = normalize(value)
    return [
      ...(/\b(?:hybrid|hibrida)\b/.test(mode) ? ['hybrid' as const] : []),
      ...(/\b(?:remote|wfa|work from anywhere|work from home|jarak jauh)\b/.test(mode) &&
      !/\b(?:not remote|no remote|remote interviews?|remote options?)\b/.test(mode)
        ? ['remote' as const]
        : []),
      ...(/\b(?:onsite|on site|in office|in person|wfo|kerja di kantor)\b/.test(mode) ? ['onsite' as const] : []),
    ]
  }
  for (const value of [structured, `${location} ${title}`]) {
    const modes = matches(value)
    if (modes.length) return modes.length === 1 ? modes[0] : null
  }
  return null
}

const indonesia =
  /\b(?:indonesia|jakarta|bandung|surabaya|yogyakarta|bali|denpasar|medan|semarang|tangerang|bekasi|depok|bogor)\b/i
const openPlace =
  /^(?:(?:fully |100% )?remote(?: first| only)?|anywhere|worldwide|global(?:ly)?|work from anywhere|wfa|apac|asia(?: pacific)?|south ?east asia|sea|international)$/i
const openText =
  /\b(?:work from anywhere|(?:remote|hire|hiring|work|candidates?|applicants?) (?:from )?(?:anywhere|worldwide|globally)|any (?:country|location)|all countries|fully distributed|apac|asia[- ]pacific|south ?east asia|(?:gmt|utc) ?\+ ?[5-9])\b/i
const restrictedText =
  /\b(?:(?:us|u\.s\.?|usa|united states|canada|uk|united kingdom|eu|europe|european union|emea|latam|india|australia)[- ](?:only|based (?:candidates|applicants))|only (?:open to|accepting|considering) (?:candidates|applicants|residents)|must (?:be (?:located|based|residing)|reside|live) in|(?:authori[sz]ed|eligible|legally (?:able|allowed)|permitted) to work in|(?:us|u\.s\.) (?:citizens?(?:hip)?|persons?|work authori[sz]ation)|security clearance|right to work in)\b/i

/**
 * Whether a remote role accepts candidates living in Indonesia. A named place other than Indonesia,
 * a residency or work-authorisation requirement, or a listing that never says where it hires all count as no.
 */
const seniorTitle =
  /\b(?:senior|sr\.?|lead|principal|staff|director|head|vp|vice president|chief|architect|expert|(?:engineer|developer|designer) (?:ii|iii|iv|[2-5]))\b/i
const juniorTitle =
  /\b(?:junior|jr\.?|entry[- ]level|graduate|fresh|trainee|apprentice|associate|new grad\w*|early career|(?:engineer|developer|designer) (?:i|1))\b/i
const entryText =
  /\b(?:fresh ?graduates?|fresh grads?|lulusan baru|entry[- ]level|new grads?|recent graduates?|no (?:prior |previous )?(?:work )?experience (?:is )?required|0\s*[-–]\s*[12]\+?\s*(?:years?|tahun)|(?:less than|under|up to|maximum|max\.?|maksimal) (?:1|2|one|two) (?:years?|tahun))\b/i

/** True when a job suits someone without full-time experience: an internship, a junior title, or text that says so. */
export function entryLevel(category: Category, title: string, text: string) {
  if (category === 'internship') return true
  if (seniorTitle.test(title)) return false
  if (juniorTitle.test(title)) return true
  if (/\bmanager\b/i.test(title)) return false
  return entryText.test(text)
}

export function remoteOpenToIndonesia(location: string, text: string) {
  if (indonesia.test(location)) return true
  const places = location
    .split(/\s*(?:[/;|,()]| - | – )\s*/)
    .map((place) => place.trim())
    .filter(Boolean)
  if (!places.length || !places.every((place) => openPlace.test(place)) || restrictedText.test(text)) return false
  return indonesia.test(text) || openText.test(text) || places.some((place) => place.toLowerCase() !== 'remote')
}
