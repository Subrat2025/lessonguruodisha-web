// Merge copy keeps target-only data, prefers source, keeps the later subscription, skips unique clashes.
import test from 'node:test'
import assert from 'node:assert/strict'
import { mergeAll, mergeUser } from '../../lib/db-merge.js'

function fakeDb(cols, uniques = {}) {
  const collection = (name) => {
    const rows = cols[name] = cols[name] || []
    return {
      countDocuments: async () => rows.length,
      listIndexes: () => ({ toArray: async () => [{ name: '_id_', key: { _id: 1 } }, ...(uniques[name] ? [{ name: uniques[name] + '_1', key: { [uniques[name]]: 1 }, unique: true }] : [])] }),
      createIndex: async () => {},
      find: (q = {}) => {
        const sel = q._id ? rows.filter((r) => q._id.$in.includes(r._id)) : rows
        return { toArray: async () => sel.map((r) => ({ ...r })), [Symbol.asyncIterator]: async function* () { for (const r of sel) yield { ...r } } }
      },
      bulkWrite: async (ops) => {
        const writeErrors = []
        ops.forEach(({ replaceOne: { replacement } }, i) => {
          const key = uniques[name]
          if (key && rows.some((r) => r._id !== replacement._id && r[key] === replacement[key])) { writeErrors.push({ index: i, code: 11000 }); return }
          const at = rows.findIndex((r) => r._id === replacement._id)
          if (at >= 0) rows[at] = { ...replacement }; else rows.push({ ...replacement })
        })
        if (writeErrors.length) throw Object.assign(new Error('E11000'), { writeErrors })
      },
    }
  }
  return { listCollections: () => ({ toArray: async () => Object.keys(cols).map((name) => ({ name, type: 'collection' })) }), collection, cols }
}

test('mergeUser keeps the later subscription', () => {
  const a = { _id: 1, name: 'new name', subscription: { expiryDate: new Date('2027-01-01') } }
  const b = { _id: 1, name: 'old', subscription: { expiryDate: new Date('2028-01-01') } }
  assert.deepEqual(mergeUser(a, b), { ...a, subscription: b.subscription })
  assert.equal(mergeUser(b, a).subscription, b.subscription)
  assert.equal(mergeUser(a, undefined), a)
})

test('merge brings source in and keeps target-only documents', async () => {
  const src = fakeDb({
    lessons: [{ _id: 'l1', t: 'new text' }, { _id: 'l2', t: 'only on .in' }],
    users: [{ _id: 'u1', mobile: '1', name: 'A2', subscription: { expiryDate: new Date('2027-01-01') } }, { _id: 'u9', mobile: '5', name: 'clash' }],
  })
  const dst = fakeDb({
    lessons: [{ _id: 'l1', t: 'old text' }, { _id: 'l3', t: 'only on .com' }],
    users: [{ _id: 'u1', mobile: '1', name: 'A', subscription: { expiryDate: new Date('2028-06-01'), plan: 'yearly' } }, { _id: 'u2', mobile: '5', name: 'play buyer' }],
    payments: [{ _id: 'p-play', method: 'google_play' }],
  }, { users: 'mobile' })
  dst.cols.payments.length // target-only collection
  const rows = await mergeAll(src, dst)
  assert.deepEqual(dst.cols.lessons.map((l) => l._id).sort(), ['l1', 'l2', 'l3'])
  assert.equal(dst.cols.lessons.find((l) => l._id === 'l1').t, 'new text')
  const u1 = dst.cols.users.find((u) => u._id === 'u1')
  assert.equal(u1.name, 'A2')
  assert.equal(u1.subscription.plan, 'yearly') // later .com subscription kept
  assert.ok(dst.cols.users.find((u) => u._id === 'u2'))
  assert.ok(!dst.cols.users.find((u) => u._id === 'u9'))
  assert.equal(rows.find((r) => r.name === 'users').conflicts, 1)
  assert.equal(rows.find((r) => r.name === 'users').state, 'ok_with_conflicts')
  assert.equal(rows.find((r) => r.name === 'lessons').state, 'ok')
  assert.equal(dst.cols.payments.length, 1)
})
