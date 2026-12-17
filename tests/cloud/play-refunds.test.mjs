// Google Play refunds take back only the days the refunded purchase added.
import test from 'node:test'
import assert from 'node:assert/strict'
import { syncPlayRefunds } from '../../lib/play-refunds.js'

const match = (doc, q) => Object.entries(q).every(([k, v]) => {
  const val = k.split('.').reduce((o, p) => (o == null ? undefined : o[p]), doc)
  if (v && typeof v === 'object' && '$exists' in v) return (val !== undefined) === v.$exists
  if (v instanceof Date) return val instanceof Date && val.getTime() === v.getTime()
  return val === v
})
const setPath = (doc, k, v) => { const ps = k.split('.'); let o = doc; ps.slice(0, -1).forEach(p => { o[p] = o[p] || {}; o = o[p] }); o[ps.at(-1)] = v }
function fakeDb(data) {
  const col = (name) => {
    const rows = data[name] = data[name] || []
    return {
      findOne: async (q) => rows.find(r => match(r, q)) || null,
      insertOne: async (doc) => { rows.push(doc) },
      findOneAndUpdate: async (q, u) => { const r = rows.find(x => match(x, q)); if (!r) return null; const before = { ...r }; Object.entries(u.$set).forEach(([k, v]) => setPath(r, k, v)); return before },
      updateOne: async (q, u, o = {}) => {
        let r = rows.find(x => match(x, q))
        if (!r) { if (!o.upsert) return { modifiedCount: 0 }; r = {}; Object.entries(q).forEach(([k, v]) => { if (!(v && typeof v === 'object')) r[k] = v }); rows.push(r); Object.entries(u.$set).forEach(([k, v]) => setPath(r, k, v)); return { upsertedCount: 1 } }
        Object.entries(u.$set).forEach(([k, v]) => setPath(r, k, v)); return { modifiedCount: 1 }
      },
    }
  }
  return { collection: col, data }
}
const D = 864e5, now = Date.now()
const opts = (voided) => ({ force: true, configured: () => true, list: async () => voided })

test('refund of the only purchase turns Premium off', async () => {
  const db = fakeDb({
    users: [{ id: 'u1', subscription: { plan: 'monthly', status: 'active', startDate: new Date(now - D), expiryDate: new Date(now + 29 * D) } }],
    payments: [{ id: 'p1', userId: 'u1', plan: 'monthly', status: 'success', playPurchaseToken: 't1', startDate: new Date(now - D), expiryDate: new Date(now + 29 * D), isRenewal: false }],
  })
  const r = await syncPlayRefunds(db, opts([{ purchaseToken: 't1', voidedTimeMillis: String(now) }]))
  assert.equal(r.revoked, 1)
  assert.equal(db.data.users[0].subscription.status, 'expired')
  assert.equal(db.data.payments[0].status, 'refunded')
})

test('refund of a renewal keeps the earlier paid days', async () => {
  const prev = new Date(now + 10 * D)
  const db = fakeDb({
    users: [{ id: 'u1', subscription: { status: 'active', expiryDate: new Date(prev.getTime() + 30 * D) } }],
    payments: [{ id: 'p2', userId: 'u1', status: 'success', playPurchaseToken: 't2', startDate: new Date(now - 20 * D), expiryDate: new Date(prev.getTime() + 30 * D), isRenewal: true, previousExpiry: prev }],
  })
  await syncPlayRefunds(db, opts([{ purchaseToken: 't2' }]))
  assert.equal(db.data.users[0].subscription.status, 'active')
  assert.equal(db.data.users[0].subscription.expiryDate.getTime(), prev.getTime())
})

test('unknown tokens and already refunded payments are ignored; second run changes nothing', async () => {
  const db = fakeDb({
    users: [{ id: 'u1', subscription: { status: 'active', expiryDate: new Date(now + 5 * D) } }],
    payments: [{ id: 'p3', userId: 'u1', status: 'refunded', playPurchaseToken: 't3', startDate: new Date(now), expiryDate: new Date(now + 5 * D) }],
  })
  const r = await syncPlayRefunds(db, opts([{ purchaseToken: 't3' }, { purchaseToken: 'nope' }]))
  assert.equal(r.revoked, 0)
  assert.equal(db.data.users[0].subscription.status, 'active')
})

test('refunded lifetime goes back to the plan the teacher had before', async () => {
  const prev = new Date(now + 40 * D)
  const db = fakeDb({
    users: [{ id: 'u1', subscription: { status: 'active', expiryDate: new Date('2099-12-31') } }],
    payments: [{ id: 'p4', userId: 'u1', status: 'success', playPurchaseToken: 't4', startDate: new Date(now), expiryDate: new Date('2099-12-31'), isRenewal: true, previousExpiry: prev }],
  })
  await syncPlayRefunds(db, opts([{ purchaseToken: 't4' }]))
  assert.equal(db.data.users[0].subscription.expiryDate.getTime(), prev.getTime())
})

test('not configured: does nothing', async () => {
  const r = await syncPlayRefunds(fakeDb({}), { configured: () => false })
  assert.equal(r.skipped, 'not_configured')
})
