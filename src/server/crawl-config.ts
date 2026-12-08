export function crawlIntervalMinutes() {
  return Number(process.env.CRAWL_INTERVAL_MINUTES ?? 180)
}
