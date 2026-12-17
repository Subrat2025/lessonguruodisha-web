// "Merge" copy: brings everything from one database into another WITHOUT deleting
// what only the target has.  Used once to bring lessonguruodisha.in's latest
// content into the shared Atlas database that lessonguruodisha.com (and the Play
// app) already write to, so teachers / Google Play payments made on .com are kept.
//
// Rules, per document (matched by _id):
//   • not in target            → inserted
//   • in both                  → source version wins (it is the newer master copy),
//                                except users: the LATER subscription of the two is kept
//   • only in target           → left alone (e.g. teachers who registered on .com)
//   • would break a unique key → skipped and counted as a "conflict" (e.g. the same mobile
//                                number registered separately on both sites)
// The source is only read.  Safe to run again.
import { BSON } from 'mongodb'

const BATCH = 500
const BATCH_BYTES = 8 * 1024 * 1024
const INDEX_OPTION_KEYS = ['unique', 'sparse', 'expireAfterSeconds', 'partialFilterExpression', 'collation',
  'weights', 'default_language', 'language_override', 'textIndexVersion', '2dsphereIndexVersion', 'bits', 'min', 'max',
  'wildcardProjection', 'hidden']

const expiryOf = (u) => {
  const s = u && u.subscription
  const t = s && s.expiryDate ? new Date(s.expiryDate).getTime() : 0
  return Number.isFinite(t) ? t : 0
}

/** The user document to write when a user exists on both sides. */
export function mergeUser(src, tgt) {
  if (!tgt) return src
  const out = { ...src }
  if (expiryOf(tgt) > expiryOf(src)) out.subscription = tgt.subscription
  return out
}

export async function mergeAll(src, dst, onRow = () => {}) {
  const infos = (await src.listCollections({}, { nameOnly: false }).toArray())
    .filter((c) => !c.name.startsWith('system.') && c.type !== 'view')
    .sort((a, b) => a.name.localeCompare(b.name))
  const rows = infos.map((c) => ({ name: c.name, source: null, copied: 0, conflicts: 0, target: null, state: 'waiting' }))
  onRow(rows)

  for (let i = 0; i < infos.length; i++) {
    const name = infos[i].name, row = rows[i]
    row.state = 'copying'
    const from = src.collection(name)
    const to = dst.collection(name)
    row.source = await from.countDocuments({})
    onRow(rows)

    // indexes first, so unique keys are enforced while merging (an index the target already has is fine)
    const indexes = (await from.listIndexes().toArray()).filter((ix) => ix.name !== '_id_')
    for (const ix of indexes) {
      const spec = {}
      for (const k of INDEX_OPTION_KEYS) if (ix[k] !== undefined) spec[k] = ix[k]
      await to.createIndex(ix.key, { name: ix.name, ...spec }).catch(() => {})
    }

    let batch = [], bytes = 0
    const flush = async () => {
      if (!batch.length) return
      let docs = batch
      if (name === 'users') {
        const existing = await to.find({ _id: { $in: docs.map((d) => d._id) } }).toArray()
        const byId = new Map(existing.map((d) => [String(d._id), d]))
        docs = docs.map((d) => mergeUser(d, byId.get(String(d._id))))
      }
      const ops = docs.map((d) => ({ replaceOne: { filter: { _id: d._id }, replacement: d, upsert: true } }))
      try {
        await to.bulkWrite(ops, { ordered: false })
        row.copied += ops.length
      } catch (e) {
        const errs = e && (e.writeErrors || (e.result && e.result.getWriteErrors && e.result.getWriteErrors())) || []
        const list = Array.isArray(errs) ? errs : [errs]
        const dup = list.filter((w) => (w.code ?? w.err?.code) === 11000).length
        if (!list.length || dup !== list.length) throw e
        row.conflicts += dup
        row.copied += ops.length - dup
      }
      batch = []; bytes = 0
      onRow(rows)
    }
    for await (const doc of from.find({}, { batchSize: BATCH })) {
      const size = BSON.calculateObjectSize(doc)
      if (batch.length && (batch.length >= BATCH || bytes + size > BATCH_BYTES)) await flush()
      batch.push(doc); bytes += size
    }
    await flush()

    row.target = await to.countDocuments({})
    // the target may hold extra documents of its own, so "ok" = everything from the source got in
    row.state = row.copied + row.conflicts === row.source ? (row.conflicts ? 'ok_with_conflicts' : 'ok') : 'mismatch'
    onRow(rows)
  }
  return rows
}
