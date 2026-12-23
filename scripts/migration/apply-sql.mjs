import fs from 'node:fs'
import pg from 'pg'

const url = process.env.POSTGRES_URL_NON_POOLING || process.env.POSTGRES_URL
const files = process.argv.slice(2)
const client = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } })
await client.connect()
for (const file of files) {
  const sql = fs.readFileSync(file, 'utf8')
  try {
    await client.query(sql)
    console.log('applied', file)
  } catch (e) {
    console.error('FAILED', file, e.message, e.position)
    if (e.where) console.error(e.where.slice(0, 400))
    process.exitCode = 1
    break
  }
}
await client.end()
