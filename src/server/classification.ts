import type { Category, Field, WorkMode } from '../opportunity'

const excluded =
  /\b(?:artificial intelligence|machine learning|deep learning|llm|generative ai|genai|ai|mlops|data scien\w*|data engineer\w*|computer vision|nlp|prompt engineer\w*|ui\s*(?:[/&_–-]+\s*|and\s+)ux|ux\b|user experience|user interface design|product design\w*|3d artist|character rigg\w*)\b/i

const fieldPatterns: Array<[Field, RegExp]> = [
  [
    '2d-art',
    /\b(?:2d\s*(?:artist|art|illustrator|animator)|(?:concept|sprite|pixel|texture) artist|sprite art|pixel art|2d animation)\b/i,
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
