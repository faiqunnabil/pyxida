import {
  closeDatabase,
  listDiscoveredSources,
  llmCache,
  recordDiscoveryRun,
  saveDiscoveredSources,
  setDiscoveredStatus,
} from '../src/server/db'
import type { DiscoveredSource } from '../src/server/db'
import { createCrawler } from '../src/server/http'
import { llmConfig } from '../src/server/llm'
import { discoverSources } from '../src/server/source-discovery'

const [command, argument] = process.argv.slice(2)
const statuses = ['pending', 'active', 'rejected'] as const
const usage = 'Usage: npm run sources -- list [pending|active|rejected] | discover | approve <url> | reject <url>'

try {
  if (command === 'list') {
    const status = statuses.find((value) => value === argument)
    if (argument && !status) throw new Error(usage)
    for (const source of await listDiscoveredSources(status))
      console.log(`${source.status.padEnd(8)} ${source.category.padEnd(11)} ${source.url}  ${source.organization}`)
  } else if (command === 'discover') {
    if (!llmConfig()) throw new Error('Set OPENROUTER_API_KEY to discover sources.')
    const known = new Set((await listDiscoveredSources()).map((source) => source.url))
    const found = await discoverSources(createCrawler(), known, { cache: llmCache })
    await saveDiscoveredSources(found)
    await recordDiscoveryRun(found.length)
    for (const source of found) console.log(`${source.status.padEnd(8)} ${source.category.padEnd(11)} ${source.url}`)
    console.log(`${found.length} new sources saved.`)
  } else if ((command === 'approve' || command === 'reject') && argument) {
    const status: DiscoveredSource['status'] = command === 'approve' ? 'active' : 'rejected'
    if (!(await setDiscoveredStatus(argument, status))) throw new Error(`No discovered source has the URL ${argument}`)
    console.log(`${argument} is now ${status}.`)
  } else {
    throw new Error(usage)
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
} finally {
  await closeDatabase()
}
