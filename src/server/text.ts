export const normalized = (value: string) =>
  value
    .normalize('NFKD')
    .toLowerCase()
    .replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
export const words = (value: string) => value.replace(/\s+/g, ' ').trim()

const roleSentence =
  /\b(?:you will|you['’]ll|in this role|we are (?:looking|seeking|hiring)|we['’]re (?:looking|seeking|hiring)|kamu akan|anda akan|kami (?:sedang )?mencari)\b/i

export function excerpt(text: string, limit = 320) {
  const sentences = (text.replace(/\s*[•●▪◦]\s*/g, '. ').match(/[^.!?]+[.!?]+(?=\s|$)/g) ?? [])
    .map((sentence) =>
      words(
        sentence
          .replace(/\b(?:[A-Z]{2,} ){2,}[A-Z]{2,}\b\s*-?/g, ' ')
          .replace(/^\s*about (?:the|this) (?:position|role|job|opportunity)\b/i, ''),
      ),
    )
    .filter((sentence) => sentence.length <= limit && !/https?:|www\.|@|\|/.test(sentence))
  const start = sentences.findIndex((sentence) => roleSentence.test(sentence))
  if (start < 0) return ''
  let summary = ''
  for (const sentence of sentences.slice(start)) {
    if (summary.length + sentence.length + 1 > limit) break
    summary = `${summary} ${sentence}`.trim()
  }
  return summary.length >= 40 ? summary : ''
}
