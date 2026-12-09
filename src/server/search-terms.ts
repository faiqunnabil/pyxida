const synonyms = [
  ['internship', 'intern', 'magang', 'praktik kerja', 'praktek kerja', 'pkl'],
  ['scholarship', 'beasiswa'],
  ['conference', 'konferensi'],
  ['workshop', 'lokakarya', 'pelatihan'],
  ['exchange', 'pertukaran'],
  ['full-time', 'full time', 'penuh waktu'],
  ['contract', 'kontrak', 'freelance', 'pekerja lepas'],
  ['remote', 'jarak jauh', 'wfh', 'work from home'],
  ['cybersecurity', 'cyber security', 'keamanan siber', 'infosec'],
  ['software', 'perangkat lunak'],
  ['developer', 'engineer', 'pengembang', 'programmer'],
  ['network', 'networking', 'jaringan'],
  ['frontend', 'front-end', 'front end'],
  ['backend', 'back-end', 'back end'],
  ['fullstack', 'full-stack', 'full stack'],
  ['mobile', 'seluler'],
  ['ui ux', 'uiux', 'ux', 'user experience'],
  ['design', 'designer', 'desain', 'desainer'],
  ['product manager', 'manajer produk', 'product owner'],
  ['project manager', 'manajer proyek'],
  ['fresh graduate', 'lulusan baru', 'entry level', 'junior'],
  ['cloud', 'komputasi awan'],
].map((group) => group.map((alternative) => alternative.split(' ')))

const stopwords = new Set([
  'lowongan',
  'loker',
  'kerja',
  'pekerjaan',
  'di',
  'untuk',
  'yang',
  'dan',
  'job',
  'jobs',
  'vacancy',
  'vacancies',
])

const operators = /"|(^|\s)-|\bor\b/

/**
 * Splits a search into the words a listing must match, each with its English and Indonesian alternatives.
 * Searches that use quotes, exclusions or "or" are left to full-text search alone.
 */
export function searchGroups(term: string): string[][] {
  if (operators.test(term)) return []
  const words = term.toLowerCase().replaceAll('/', ' ').split(/\s+/).filter(Boolean)
  const groups: string[][] = []
  for (let index = 0; index < words.length;) {
    const match = synonyms
      .flatMap((group) =>
        group
          .filter((alternative) => alternative.every((word, offset) => words[index + offset] === word))
          .map((alternative) => ({ group, length: alternative.length })),
      )
      .sort((a, b) => b.length - a.length)[0]
    if (match) {
      groups.push(match.group.map((alternative) => alternative.join(' ')))
      index += match.length
    } else {
      if (!stopwords.has(words[index])) groups.push([words[index]])
      index += 1
    }
  }
  return (groups.length ? groups : words.map((word) => [word])).slice(0, 8)
}
