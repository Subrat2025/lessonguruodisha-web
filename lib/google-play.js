// Google Play purchase checks for the Play Store app (Play Billing).
//
// The Play app sells each Premium plan as a one-time product whose product ID
// is the plan's id (monthly, quarterly, semi_annual, yearly, ...).  After a
// purchase the app sends the purchase token here; we ask Google whether it is
// a real, paid purchase before turning Premium on.
//
// Needs one environment variable on the server:
//   GOOGLE_PLAY_SERVICE_ACCOUNT  the JSON key of a Google Cloud service account
//                                that has access to the app in Play Console
//                                (Users and permissions → "View financial data,
//                                orders" + "Manage orders").
import crypto from 'crypto'

export const PLAY_PACKAGE = 'com.lessonguruodisha.app'

let cached = { token: null, exp: 0 }

function serviceAccount() {
  const raw = process.env.GOOGLE_PLAY_SERVICE_ACCOUNT
  if (!raw) return null
  try {
    const sa = JSON.parse(raw)
    return sa.client_email && sa.private_key ? sa : null
  } catch {
    return null
  }
}

export function playBillingConfigured() {
  return !!serviceAccount()
}

const b64url = (buf) => Buffer.from(buf).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')

async function accessToken() {
  if (cached.token && Date.now() < cached.exp - 60000) return cached.token
  const sa = serviceAccount()
  if (!sa) throw new Error('Play billing is not configured')
  const now = Math.floor(Date.now() / 1000)
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
  const claims = b64url(JSON.stringify({
    iss: sa.client_email,
    scope: 'https://www.googleapis.com/auth/androidpublisher',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
  }))
  const signature = b64url(crypto.createSign('RSA-SHA256').update(`${header}.${claims}`).sign(sa.private_key))
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${header}.${claims}.${signature}`,
    }),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok || !data.access_token) throw new Error('Google sign-in failed: ' + (data.error_description || data.error || res.status))
  cached = { token: data.access_token, exp: Date.now() + (data.expires_in || 3600) * 1000 }
  return cached.token
}

/**
 * Asks Google about one product purchase.
 * Returns Google's ProductPurchase resource:
 *   purchaseState 0 = purchased, 1 = cancelled, 2 = pending
 *   consumptionState 0 = not consumed yet, 1 = consumed
 *   obfuscatedExternalAccountId = what the app passed (our hashed user id)
 */
export async function getProductPurchase(productId, purchaseToken) {
  const token = await accessToken()
  const url = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${PLAY_PACKAGE}` +
    `/purchases/products/${encodeURIComponent(productId)}/tokens/${encodeURIComponent(purchaseToken)}`
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const err = new Error(data?.error?.message || `Google Play check failed (${res.status})`)
    err.status = res.status
    throw err
  }
  return data
}

/** The account tag the app sends with a purchase, so a token can't be reused by someone else. */
export function playAccountTag(userId) {
  return crypto.createHash('sha256').update('lg-play:' + String(userId)).digest('hex').slice(0, 64)
}

/**
 * Purchases Google refunded, charged back or cancelled (Voided Purchases API).
 * Google keeps 30 days of history; startTimeMs must be within that.
 */
export async function listVoidedPurchases(startTimeMs) {
  const token = await accessToken()
  const out = []
  let pageToken = ''
  for (let i = 0; i < 20; i++) {
    const q = new URLSearchParams({ startTime: String(startTimeMs), type: '0', maxResults: '1000' })
    if (pageToken) q.set('token', pageToken)
    const res = await fetch(`https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${PLAY_PACKAGE}/purchases/voidedpurchases?${q}`,
      { headers: { Authorization: `Bearer ${token}` } })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data?.error?.message || `Voided purchases check failed (${res.status})`)
    out.push(...(data.voidedPurchases || []))
    pageToken = data.tokenPagination?.nextPageToken || ''
    if (!pageToken) break
  }
  return out
}
