import { readdir, readFile } from 'node:fs/promises'
import { closeDatabase, database } from '../src/server/db'

try {
  const directory = new URL('../db/', import.meta.url)
  const migrations = (await readdir(directory)).filter((file) => /^\d{3}_.+\.sql$/.test(file)).sort()
  const client = await database().connect()
  try {
    await client.query('BEGIN')
    await client.query('SELECT pg_advisory_xact_lock(483219765)')
    await client.query(
      'CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())',
    )
    const applied = await client.query<{ name: string }>('SELECT name FROM schema_migrations')
    const known = new Set(applied.rows.map(({ name }) => name))
    for (const file of migrations) {
      if (known.has(file)) continue
      await client.query(await readFile(new URL(file, directory), 'utf8'))
      await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file])
    }
    await client.query('COMMIT')
    console.log(JSON.stringify({ event: 'schema_ready', migrations: migrations.length }))
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
} finally {
  await closeDatabase()
}
