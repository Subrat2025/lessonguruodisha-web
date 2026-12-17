import crypto from 'crypto'
import { listVoidedPurchases, playBillingConfigured } from './google-play.js'

// -----------------------------------------------------------------------------
// 💸 Google Play refunds — turn Premium off for purchases Google refunded,
//    charged back or cancelled.  Takes back only the days that purchase added,
//    so other purchases on the same account are kept.  Safe to run repeatedly.
// -----------------------------------------------------------------------------
export async function syncPlayRefunds(d, { force = false, list = listVoidedPurchases, configured = playBillingConfigured } = {}) {
  if (!configured()) return { skipped: 'not_configured' }
  const now = Date.now()
  // one run at a time, at most every 6 hours (across all server instances)
  const cur = await d.collection('settings').findOne({ key: 'playRefundSync' })
  const last = cur?.runAt ? new Date(cur.runAt).getTime() : 0
  if (!force && now - last < 6 * 3600e3) return { skipped: 'recent' }
  const claim = await d.collection('settings').updateOne(
    { key: 'playRefundSync', runAt: cur?.runAt ?? { $exists: false } },
    { $set: { runAt: new Date(now) } },
    { upsert: !cur },
  ).catch(() => null)
  if (!claim || (!claim.modifiedCount && !claim.upsertedCount)) return { skipped: 'busy' }
  const since = now - 29 * 864e5
  const voided = await list(since)
  let revoked = 0
  for (const v of voided) {
    const pay = await d.collection('payments').findOne({ playPurchaseToken: v.purchaseToken })
    if (!pay || pay.status !== 'success') continue
    const claimed = await d.collection('payments').findOneAndUpdate(
      { id: pay.id, status: 'success' },
      { $set: { status: 'refunded', refundedAt: new Date(Number(v.voidedTimeMillis) || now), refundReason: v.voidedReason ?? null, refundSource: v.voidedSource ?? null } },
    )
    if (!claimed) continue
    const user = await d.collection('users').findOne({ id: pay.userId })
    const sub = user?.subscription || {}
    const curExp = sub.expiryDate ? new Date(sub.expiryDate) : null
    let newExp = null
    if (curExp && pay.expiryDate) {
      const payExp = new Date(pay.expiryDate)
      const base = pay.isRenewal && pay.previousExpiry ? new Date(pay.previousExpiry) : new Date(pay.startDate || pay.createdAt || now)
      if (payExp.getFullYear() >= 2099) newExp = pay.previousExpiry && new Date(pay.previousExpiry).getTime() > now ? new Date(pay.previousExpiry) : null
      else if (curExp.getFullYear() >= 2099) newExp = curExp // a lifetime bought later stays
      else newExp = new Date(curExp.getTime() - Math.max(0, payExp.getTime() - base.getTime()))
    }
    const stillActive = newExp && newExp.getTime() > now
    await d.collection('users').updateOne({ id: pay.userId }, {
      $set: stillActive
        ? { 'subscription.expiryDate': newExp, 'subscription.status': 'active' }
        : { 'subscription.expiryDate': new Date(now), 'subscription.status': 'expired' },
    })
    await d.collection('admin_logs').insertOne({
      id: crypto.randomUUID(), type: 'play_refund', severity: 'warning',
      paymentId: pay.id, userId: pay.userId, plan: pay.plan, playOrderId: pay.playOrderId || v.orderId || null,
      previousExpiry: curExp, newExpiry: stillActive ? newExp : null, voidedReason: v.voidedReason ?? null,
      createdAt: new Date(), message: `Google Play refund: Premium ${stillActive ? 'shortened' : 'turned off'}`,
    })
    revoked++
  }
  await d.collection('settings').updateOne({ key: 'playRefundSync' }, { $set: { lastResult: { checked: voided.length, revoked, at: new Date() } } }, { upsert: true })
  return { checked: voided.length, revoked }
}

