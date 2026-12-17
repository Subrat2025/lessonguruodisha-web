// Admin "Bring in data from another database" (merge): reads another MongoDB database
// (e.g. lessonguruodisha.in's database on the same Atlas cluster) and merges it into THIS
// site's database with lib/db-merge.js. Nothing in this site's database is deleted; the
// other database is only read. A source address typed in is used for this run only, never saved.
import { MongoClient } from 'mongodb'
import { mergeAll } from './db-merge.js'
import { maskUrl } from './db-transfer.js'

const g = globalThis
if (!g.__dbImport) g.__dbImport = { running: false, status: 'idle', startedAt: null, finishedAt: null, source: '', current: '', rows: [], error: '', by: '' }
export const importState = () => ({ ...g.__dbImport, rows: g.__dbImport.rows.map((r) => ({ ...r })) })

/** @param {import('mongodb').Db} ownDb this site's database (the target) */
export async function startImport(ownDb, { sourceUrl, sourceDb, by = '' }) {
  const s = g.__dbImport
  if (s.running) throw Object.assign(new Error('An import is already running.'), { status: 409 })
  sourceUrl = String(sourceUrl || '').trim()
  sourceDb = String(sourceDb || '').trim()
  if (sourceUrl && !/^mongodb(\+srv)?:\/\/[^\s]+$/.test(sourceUrl)) throw Object.assign(new Error('The address must start with mongodb+srv:// or mongodb://'), { status: 400 })
  if (!/^[A-Za-z0-9_-]{1,60}$/.test(sourceDb)) throw Object.assign(new Error('Database name: letters, numbers, _ and - only.'), { status: 400 })
  if (!sourceUrl && sourceDb === ownDb.databaseName) throw Object.assign(new Error('That is this site\'s own database. Enter the OTHER database name.'), { status: 400 })

  let client = null
  let src
  try {
    if (sourceUrl) {
      client = new MongoClient(sourceUrl, { serverSelectionTimeoutMS: 15000 })
      await client.connect()
      src = client.db(sourceDb)
    } else {
      src = ownDb.client.db(sourceDb) // same cluster and login as this site
    }
    const cols = await src.listCollections({}, { nameOnly: true }).toArray()
    if (!cols.length) throw new Error(`Database "${sourceDb}" is empty or does not exist.`)
  } catch (e) {
    if (client) await client.close().catch(() => {})
    const msg = String(e && e.message || e).replace(sourceUrl || '\u0000', maskUrl(sourceUrl))
    throw Object.assign(new Error('Cannot read the other database: ' + msg), { status: 400 })
  }

  Object.assign(s, { running: true, status: 'running', startedAt: new Date().toISOString(), finishedAt: null,
    source: `${sourceUrl ? maskUrl(sourceUrl) : 'same cluster'} / ${sourceDb}`, current: '', rows: [], error: '', by })
  ;(async () => {
    try {
      await mergeAll(src, ownDb, (rows) => { s.rows = rows; s.current = (rows.find((r) => r.state === 'copying') || {}).name || '' })
      s.status = s.rows.every((r) => String(r.state).startsWith('ok')) ? 'done' : 'done_with_mismatch'
    } catch (e) {
      s.status = 'failed'; s.error = String(e && e.message || e).replace(sourceUrl || '\u0000', maskUrl(sourceUrl))
    } finally {
      s.running = false; s.current = ''; s.finishedAt = new Date().toISOString()
      if (client) await client.close().catch(() => {})
    }
  })()
  return importState()
}
