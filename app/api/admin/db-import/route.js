// Admin only. Merge another database into this one (nothing here is deleted). The other database is only read.
// GET  /api/admin/db-import  -> progress of the current/last import
// POST /api/admin/db-import  { sourceUrl?, sourceDb, password, confirm: 'MERGE' } -> starts the import
import { NextResponse } from 'next/server'
import { getDb } from '@/lib/mongodb'
import { getUser, verifyPassword } from '@/lib/auth'
import { startImport, importState } from '@/lib/db-import'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

async function admin(request, d) {
  const p = getUser(request)
  if (!p) throw Object.assign(new Error('Unauthorized'), { status: 401 })
  if (p.role !== 'admin') throw Object.assign(new Error('Admin only'), { status: 403 })
  const u = await d.collection('users').findOne({ id: p.id }, { projection: { _id: 0, id: 1, name: 1, mobile: 1, password: 1, role: 1 } })
  if (!u || u.role !== 'admin') throw Object.assign(new Error('Admin only'), { status: 403 })
  return u
}
const fail = (e) => NextResponse.json({ error: e.message || 'Failed' }, { status: e.status || 500 })

export async function GET(request) {
  try {
    const d = await getDb()
    await admin(request, d)
    return NextResponse.json({ ...importState(), dbName: d.databaseName })
  } catch (e) { return fail(e) }
}

export async function POST(request) {
  try {
    const d = await getDb()
    const u = await admin(request, d)
    const body = await request.json().catch(() => ({}))
    if (body.confirm !== 'MERGE') throw Object.assign(new Error('Type MERGE to confirm.'), { status: 400 })
    if (!u.password || !(await verifyPassword(String(body.password || ''), u.password))) {
      throw Object.assign(new Error('Wrong admin password.'), { status: 403 })
    }
    const st = await startImport(d, { sourceUrl: body.sourceUrl, sourceDb: body.sourceDb, by: `${u.name || ''} ${u.mobile || ''}`.trim() })
    console.log(`[db-import] started by ${u.id} <- ${st.source}`)
    return NextResponse.json(st)
  } catch (e) { return fail(e) }
}
