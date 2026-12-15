'use client'
// Premium plans inside the Play Store app, paid with Google Play Billing.
// Prices come from Google Play (what the teacher is really charged); each Play
// product ID is the plan id. No website prices or outside payment links here
// (Google Play Payments policy).
import { useEffect, useMemo, useRef, useState } from 'react'

const BENEFITS = [
  ['📚', 'All lesson plans', 'Class 1–10, every chapter'],
  ['📝', 'Question papers', 'Builder + answer keys'],
  ['✋', 'Panchapadi & ABP', '5-step activity plans'],
  ['📄', 'One-page PDF', 'With signature space'],
]

// Card looks, by plan id (anything else gets the last one)
const LOOK = {
  yearly: { grad: 'from-fuchsia-600 via-pink-500 to-orange-400', badge: '🔥 BEST VALUE', emoji: '👑' },
  three_year_annual_plan: { grad: 'from-violet-600 via-indigo-600 to-blue-500', badge: '💎 BIGGEST SAVING', emoji: '💎' },
  lifetime: { grad: 'from-slate-900 via-indigo-900 to-purple-800', badge: '♾️ PAY ONCE', emoji: '♾️' },
  semi_annual: { grad: 'from-emerald-500 to-teal-600', badge: null, emoji: '🌟' },
  quarterly: { grad: 'from-sky-500 to-blue-600', badge: null, emoji: '⭐' },
  monthly: { grad: 'from-amber-400 to-orange-500', badge: '✨ TRY IT', emoji: '🌱' },
  _: { grad: 'from-purple-500 to-pink-500', badge: null, emoji: '⭐' },
}
const ORDER = ['yearly', 'three_year_annual_plan', 'semi_annual', 'quarterly', 'monthly', 'lifetime']

const rupees = (n) => '₹' + Math.round(n).toLocaleString('en-IN')

export const playBillingApp = () => {
  try { return !!(typeof window !== 'undefined' && window.LGApp && window.LGApp.billingAvailable && window.LGApp.billingAvailable()) } catch { return false }
}

export default function PlayPlansView({ api, user, active, go }) {
  const [plans, setPlans] = useState([])
  const [products, setProducts] = useState(null) // null = loading
  const [tag, setTag] = useState(null)
  const [busy, setBusy] = useState(null) // productId while buying
  const [stage, setStage] = useState(null) // { kind: 'checking'|'done'|'pending'|'error', msg }
  const handled = useRef(new Set())

  useEffect(() => {
    api('/plans').then(r => setPlans((r.plans || []).filter(p => Number(p.price) > 0 && !p.ambassadorOnly))).catch(() => setPlans([]))
    if (user) api('/play/config').then(r => setTag(r.accountTag || null)).catch(() => {})
  }, [api, user])

  // Ask Google Play for the real prices once we know the plan ids
  useEffect(() => {
    if (!plans.length) return
    try { window.LGApp.billingProducts(JSON.stringify(plans.map(p => p.id))) } catch {}
    const t = setTimeout(() => setProducts(p => p || []), 12000)
    return () => clearTimeout(t)
  }, [plans])

  useEffect(() => {
    const confirm = async (d) => {
      if (!d.purchaseToken || handled.current.has(d.purchaseToken)) return
      if (d.state === 'pending') { setStage({ kind: 'pending' }); setBusy(null); return }
      if (d.state !== 'purchased') return
      if (!user) { setStage({ kind: 'error', msg: 'Please log in to activate your purchase.' }); return }
      handled.current.add(d.purchaseToken)
      setStage({ kind: 'checking' })
      try {
        const r = await api('/play/verify', { method: 'POST', body: { productId: d.productId, purchaseToken: d.purchaseToken }, noRetry: false })
        if (r.consume) try { window.LGApp.billingConsume(d.purchaseToken) } catch {}
        setStage({ kind: 'done', expiry: r.expiryDate })
      } catch (e) {
        handled.current.delete(d.purchaseToken)
        setStage({ kind: 'error', msg: e?.message || 'Could not activate. Your payment is safe — open this page again to retry.' })
      } finally { setBusy(null) }
    }
    const on = (e) => {
      const d = e.detail || {}
      if (d.type === 'products') setProducts(d.products || [])
      else if (d.type === 'purchase' || d.type === 'restore') confirm(d)
      else if (d.type === 'cancelled') setBusy(null)
      else if (d.type === 'error') { setBusy(null); if (d.message) setStage({ kind: 'error', msg: d.message }) }
    }
    window.addEventListener('lgbilling', on)
    // finish any purchase that was paid but not activated (app closed mid-way)
    if (user) try { window.LGApp.billingRestore() } catch {}
    return () => window.removeEventListener('lgbilling', on)
  }, [api, user])

  const cards = useMemo(() => {
    if (!products) return []
    const byId = Object.fromEntries(products.map(p => [p.id, p]))
    return plans.filter(p => byId[p.id]).map(p => {
      const g = byId[p.id]
      const price = g.micros / 1e6
      const days = Number(p.days) || 30
      const lifetime = days >= 3650 || p.id === 'lifetime'
      const mrp = Number(p.originalPrice) || 0
      const label = g.currency === 'INR' && Number.isInteger(price) ? rupees(price) : g.price
      return { plan: p, g, label, price, days, lifetime, mrp: mrp > price ? mrp : 0, perMonth: lifetime ? 0 : price / (days / 30), look: LOOK[p.id] || LOOK._ }
    }).sort((a, b) => (ORDER.indexOf(a.plan.id) + 1 || 99) - (ORDER.indexOf(b.plan.id) + 1 || 99))
  }, [plans, products])

  const buy = (c) => {
    if (!user) { go('login'); return }
    setStage(null)
    setBusy(c.plan.id)
    try { window.LGApp.billingBuy(c.plan.id, tag || '') } catch { setBusy(null) }
  }

  const sub = user?.subscription || {}
  const expiry = sub.expiryDate ? new Date(sub.expiryDate) : null
  const lifetimeNow = expiry && expiry.getTime() - Date.now() > 3650 * 864e5
  const daysLeft = expiry ? Math.max(0, Math.ceil((expiry - Date.now()) / 864e5)) : 0
  const [hero, ...rest] = cards

  return (
    <div className="pb-28 min-h-screen bg-gradient-to-b from-indigo-50 via-white to-pink-50">
      {/* Hero */}
      <div className="relative overflow-hidden bg-gradient-to-br from-indigo-700 via-purple-700 to-fuchsia-600 text-white px-5 pt-6 pb-16 rounded-b-[2.5rem] shadow-xl">
        <div className="absolute -top-16 -right-10 w-56 h-56 bg-yellow-300/30 rounded-full blur-3xl" />
        <div className="absolute -bottom-20 -left-10 w-56 h-56 bg-pink-400/30 rounded-full blur-3xl" />
        <button onClick={() => go('home')} className="relative text-white/90 text-sm font-semibold">← Back</button>
        <div className="relative text-center mt-3">
          <div className="text-6xl drop-shadow-lg animate-bounce" style={{ animationDuration: '2.4s' }}>👑</div>
          <h1 className="text-[28px] leading-tight font-black mt-2">Teach smarter.<br /><span className="bg-gradient-to-r from-yellow-200 to-amber-300 bg-clip-text text-transparent">Unlock everything.</span></h1>
          <p className="text-sm text-white/85 mt-2 od">ସବୁ ପାଠ ଯୋଜନା, ପ୍ରଶ୍ନପତ୍ର ଓ PDF – ଗୋଟିଏ ଆପରେ</p>
          {active && (
            <div className="mt-4 inline-flex items-center gap-2 bg-emerald-400/25 border border-emerald-200/50 rounded-full px-4 py-1.5 text-sm font-bold">
              ✅ Premium active {lifetimeNow ? '· Lifetime' : `· ${daysLeft} days left`}
            </div>
          )}
        </div>
      </div>

      {/* Benefits */}
      <div className="px-4 -mt-10 relative">
        <div className="grid grid-cols-2 gap-2.5">
          {BENEFITS.map(([e, t, s]) => (
            <div key={t} className="bg-white rounded-2xl p-3 shadow-lg shadow-indigo-100 border border-indigo-50">
              <div className="text-2xl">{e}</div>
              <p className="font-extrabold text-[13px] text-slate-800 mt-1">{t}</p>
              <p className="text-[11px] text-slate-500">{s}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Status */}
      {stage && (
        <div className="px-4 mt-5">
          <div className={`rounded-2xl p-4 text-sm font-semibold shadow ${stage.kind === 'done' ? 'bg-emerald-500 text-white' : stage.kind === 'error' ? 'bg-rose-50 text-rose-700 border border-rose-200' : 'bg-amber-50 text-amber-800 border border-amber-200'}`}>
            {stage.kind === 'checking' && '⏳ Confirming your payment with Google Play…'}
            {stage.kind === 'pending' && '⏳ Payment is pending. Premium turns on as soon as Google Play confirms it.'}
            {stage.kind === 'error' && '⚠️ ' + stage.msg}
            {stage.kind === 'done' && (
              <div className="text-center">
                <div className="text-4xl">🎉</div>
                <p className="text-lg font-black mt-1">Premium is active!</p>
                <p className="text-xs opacity-90 od">ଧନ୍ୟବାଦ! ଆପଣଙ୍କ Premium ଚାଲୁ ହୋଇଗଲା।</p>
                <button onClick={() => window.location.assign('/')} className="mt-3 bg-white text-emerald-700 font-extrabold rounded-xl px-5 py-2">Start teaching →</button>
              </div>
            )}
          </div>
        </div>
      )}

      {!user && (
        <div className="px-4 mt-5">
          <button onClick={() => go('login')} className="w-full rounded-2xl py-3.5 font-extrabold text-white bg-gradient-to-r from-indigo-600 to-fuchsia-600 shadow-lg">Log in to choose a plan</button>
        </div>
      )}

      {/* Plans */}
      <div className="px-4 mt-6">
        <p className="text-[11px] font-black tracking-widest text-fuchsia-600">CHOOSE YOUR PLAN</p>
        {products === null && (
          <div className="mt-3 space-y-3">{[0, 1, 2].map(i => <div key={i} className="h-24 rounded-3xl bg-slate-200/70 animate-pulse" />)}</div>
        )}
        {products !== null && !cards.length && (
          <div className="mt-3 rounded-2xl bg-white p-5 text-center text-sm text-slate-600 shadow">Plans are not available right now. Please check your internet and open this page again.</div>
        )}

        {hero && (
          <div className={`mt-3 relative overflow-hidden rounded-3xl p-5 text-white shadow-2xl bg-gradient-to-br ${hero.look.grad} ring-4 ring-yellow-300/60`}>
            <div className="absolute -top-10 -right-6 w-40 h-40 bg-white/20 rounded-full blur-2xl" />
            {hero.look.badge && <span className="absolute top-4 right-4 bg-yellow-300 text-slate-900 text-[10px] font-black px-2.5 py-1 rounded-full shadow">{hero.look.badge}</span>}
            <div className="relative">
              <div className="text-4xl">{hero.look.emoji}</div>
              <p className="text-lg font-black mt-1">{hero.plan.name}</p>
              <div className="flex items-end gap-2 mt-1">
                <span className="text-4xl font-black">{hero.label}</span>
                {hero.mrp > 0 && <span className="text-base line-through opacity-75 mb-1">{rupees(hero.mrp)}</span>}
              </div>
              <p className="text-sm font-semibold opacity-95 mt-1">
                {hero.lifetime ? 'Pay once, use forever' : `Only ${rupees(hero.perMonth)} / month`}
                {hero.mrp > 0 && ` · You save ${rupees(hero.mrp - hero.price)}`}
              </p>
              <button disabled={!!busy} onClick={() => buy(hero)} className="mt-4 w-full rounded-2xl py-3.5 bg-white text-fuchsia-700 font-black text-base shadow-lg active:scale-[0.98] transition disabled:opacity-70">
                {busy === hero.plan.id ? 'Opening Google Play…' : `Get ${hero.plan.name} →`}
              </button>
            </div>
          </div>
        )}

        <div className="mt-3 space-y-3">
          {rest.map(c => (
            <button key={c.plan.id} disabled={!!busy} onClick={() => buy(c)} className="w-full text-left bg-white rounded-3xl p-4 shadow-md border border-slate-100 flex items-center gap-3 active:scale-[0.99] transition disabled:opacity-70">
              <div className={`w-14 h-14 rounded-2xl bg-gradient-to-br ${c.look.grad} flex items-center justify-center text-2xl shadow-md flex-shrink-0`}>{c.look.emoji}</div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <p className="font-extrabold text-slate-800">{c.plan.name}</p>
                  {c.look.badge && <span className="text-[9px] font-black bg-pink-100 text-pink-700 px-2 py-0.5 rounded-full">{c.look.badge}</span>}
                </div>
                <p className="text-[12px] text-slate-500 mt-0.5">
                  {c.lifetime ? 'Pay once, use forever' : `${rupees(c.perMonth)} / month`}
                  {c.mrp > 0 && <span className="text-emerald-600 font-bold"> · Save {rupees(c.mrp - c.price)}</span>}
                </p>
              </div>
              <div className="text-right flex-shrink-0">
                <p className="text-xl font-black text-slate-900">{c.label}</p>
                {c.mrp > 0 && <p className="text-[11px] line-through text-slate-400">{rupees(c.mrp)}</p>}
                <span className="inline-block mt-1 text-[11px] font-black text-white bg-gradient-to-r from-indigo-600 to-fuchsia-600 rounded-full px-3 py-1">{busy === c.plan.id ? '…' : 'Buy'}</span>
              </div>
            </button>
          ))}
        </div>

        {/* Trust */}
        <div className="mt-6 grid grid-cols-3 gap-2 text-center">
          {[['🔒', 'Secure', 'Google Play'], ['⚡', 'Instant', 'Turns on at once'], ['🔁', 'Same account', 'Website & app']].map(([e, t, s]) => (
            <div key={t} className="bg-white/80 rounded-2xl p-2.5 border border-slate-100">
              <div className="text-xl">{e}</div>
              <p className="text-[11px] font-extrabold text-slate-700">{t}</p>
              <p className="text-[10px] text-slate-500">{s}</p>
            </div>
          ))}
        </div>
        <p className="text-[11px] text-slate-500 text-center mt-4 px-2">One-time payment through Google Play. No auto-renewal. Premium is linked to your Lesson Guru account, so it also works when you log in on the website.</p>
      </div>
    </div>
  )
}
