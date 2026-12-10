/* Premium Plans for the Direct app: the website's Premium page (design 2,
   components/premium/PremiumPlansPage.jsx) rebuilt for the hub. Prices come from /api/plans and
   /api/offers/active with the same offer maths as lib/plan-pricing.js. Paying happens on the
   website checkout: Upgrade → /plans?buy=<id>, QR → /plans?qr=<id>. Never used in the Play app. */
(function () {
  'use strict'
  const LG = window.LG
  const { esc } = LG
  const fmt = (n) => Number(n || 0).toLocaleString('en-IN')
  const tick = (sz = 15, c = '#0F766E', sw = 3) => `<svg width="${sz}" height="${sz}" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="${sw}" stroke-linecap="round"><path d="M5 12l5 5 9-10"/></svg>`
  const Ic = {
    back: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round"><path d="M15 18l-6-6 6-6"/></svg>',
    help: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17.5v.01"/></svg>',
    crownW: '<svg width="32" height="32" viewBox="0 0 24 24" fill="#fff"><path d="M3 8l4.5 3.5L12 5l4.5 6.5L21 8l-2 10H5L3 8z"/><rect x="5" y="19" width="14" height="2" rx="1"/></svg>',
    boltW: '<svg width="18" height="18" viewBox="0 0 24 24" fill="#fff"><path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z"/></svg>',
    star: '<svg width="13" height="13" viewBox="0 0 24 24" fill="#FFE08A"><path d="M12 2l2.9 6.3 6.9.7-5.2 4.6 1.5 6.8L12 17l-6.1 3.4 1.5-6.8L2.2 9l6.9-.7L12 2z"/></svg>',
    qr: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#0F766E" stroke-width="2" stroke-linecap="round"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3M21 14v.01M14 21h7v-4"/></svg>',
    chev: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#6B8285" stroke-width="2.4" stroke-linecap="round"><path d="M6 9l6 6 6-6"/></svg>',
    wa: '<svg width="28" height="28" viewBox="0 0 24 24" fill="#22C55E"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2z"/></svg>',
    cur: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#6EE7B7" stroke-width="2.6" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-6"/></svg>',
  }
  const planIcon = (p) => {
    const d = p.days || 0
    const s = (path) => `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round">${path}</svg>`
    if (d >= 365 * 99) return ['linear-gradient(145deg,#FFE08A,#F59E0B)', '<svg width="22" height="22" viewBox="0 0 24 24" fill="#fff"><path d="M3 8l4.5 3.5L12 5l4.5 6.5L21 8l-2 10H5L3 8z"/></svg>']
    if (d >= 1000) return ['linear-gradient(145deg,#C4B5FD,#8B5CF6)', s('<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>')]
    if (d >= 150) return ['linear-gradient(145deg,#FDE68A,#F59E0B)', s('<circle cx="12" cy="12" r="9"/><path d="M12 3v9h9"/>')]
    if (d >= 80) return ['linear-gradient(145deg,#7DD3FC,#0EA5E9)', s('<path d="M12 21c-4-3-7-6-7-10a7 7 0 0 1 14 0c0 4-3 7-7 10z"/><circle cx="12" cy="11" r="2.5"/>')]
    return ['linear-gradient(145deg,#86EFAC,#10B981)', s('<path d="M12 20V10M12 10c0-4 3-6 7-6 0 4-3 6-7 6zM12 13c0-3-2-5-6-5 0 3 2 5 6 5z"/>')]
  }
  const FAQ = [
    ['When does my plan start?', 'Immediately. Your premium access turns on the moment your payment succeeds — no waiting.'],
    ['Can I use it on more than one phone?', 'Your plan is linked to your account (mobile number). You can log in on another phone, but heavy simultaneous use on many devices may be limited.'],
    ['Paid but premium not active?', 'Open the app and pull to refresh your plan. If it\'s still not active after a few minutes, message us on WhatsApp with your payment screenshot and we\'ll fix it fast.'],
  ]

  // ---- same offer maths as lib/plan-pricing.js ----
  function resolveOffer(plan, global, now) {
    const po = plan.offer
    if (po && po.enabled && (!po.startsAt || new Date(po.startsAt).getTime() <= now) && (!po.endsAt || new Date(po.endsAt).getTime() > now) && Number(po.discountValue) > 0) {
      return { name: po.name || 'Plan Offer', discountType: po.discountType || 'percent', discountValue: Number(po.discountValue) || 0, endsAt: po.endsAt || null }
    }
    if (global) {
      const ap = Array.isArray(global.applicablePlanIds) ? global.applicablePlanIds : []
      if ((!ap.length || ap.includes(plan.id)) && (!global.startsAt || new Date(global.startsAt).getTime() <= now) && (!global.endsAt || new Date(global.endsAt).getTime() > now)) return global
    }
    return null
  }
  function finalPrice(plan, offer) {
    const price = Math.max(0, Number(plan.price || 0))
    let disc = 0
    if (offer && offer.discountType === 'percent') disc = Math.floor(price * Math.max(0, Math.min(100, Number(offer.discountValue || 0))) / 100)
    else if (offer && offer.discountType === 'fixed') disc = Math.max(0, Math.min(price, Number(offer.discountValue || 0)))
    return Math.max(1, price - disc)
  }

  const st = { offer: null, offerAt: 0, faq: -1, compare: false }
  function loadOffer(rerender) {
    if (Date.now() - st.offerAt < 5 * 60 * 1000) return
    st.offerAt = Date.now()
    LG.api('/offers/active').then(r => { st.offer = (r && r.offer) || null; rerender() }).catch(() => {})
  }

  /** Full Premium page HTML for #s-premium. plans = /api/plans list, u = signed-in user (or null). */
  LG.premiumPage = function (plans, u, rerender) {
    loadOffer(rerender)
    const now = Date.now()
    const offerOf = (p) => resolveOffer(p, st.offer, now)
    const priceOf = (p) => finalPrice(p, offerOf(p))
    const wasOf = (p) => { const fp = priceOf(p), base = Math.max(0, Number(p.price || 0)); if (base > fp) return base; const o = Math.max(0, Number(p.originalPrice || 0)); return o > fp ? o : 0 }
    const savingsOf = (p) => Math.max(0, wasOf(p) - priceOf(p))
    const perMonth = (p) => Math.round(priceOf(p) / (Math.max(1, p.days) / 30))
    const perDay = (p) => (priceOf(p) / Math.max(1, p.days)).toFixed(2)
    const sub = (u && u.subscription) || {}
    const subActive = sub.status === 'active' && sub.expiryDate && new Date(sub.expiryDate).getTime() > now
    const currentPlanId = sub.plan || ''

    const paid = plans.filter(p => p.id !== 'free' && p.price > 0)
    const lifetime = paid.find(p => p.days >= 365 * 99 || /life/i.test(p.id))
    const nonLife = paid.filter(p => p !== lifetime)
    const featured = nonLife.find(p => p.id === 'yearly') || nonLife.find(p => p.popular) || nonLife.find(p => p.days >= 360 && p.days <= 400) || nonLife.slice().sort((a, b) => b.days - a.days)[0]
    const more = nonLife.filter(p => p !== featured).sort((a, b) => b.days - a.days)
    const freePlan = plans.find(p => p.id === 'free' || p.price <= 0)
    const isFreeUser = !currentPlanId || currentPlanId === 'free' || !subActive
    const isCurrent = (p) => p && currentPlanId === p.id && subActive
    const lowestPM = more.length ? more.slice().sort((a, b) => perMonth(a) - perMonth(b))[0] : null
    const included = (paid.map(p => Array.isArray(p.features) ? p.features : []).sort((a, b) => b.length - a.length)[0] || [])
      .map(f => String(f).replace(/^✅\s*/, '').replace(/^[^\w₹]+/, '').trim()).filter(Boolean).slice(0, 12)
    const offerLive = !!st.offer && (!st.offer.endsAt || new Date(st.offer.endsAt).getTime() > now)
    const offerEnds = st.offer && st.offer.endsAt ? new Date(st.offer.endsAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : ''
    const minDays = Math.min(...more.map(p => p.days || 0))
    const badgeFor = (p) => p === lowestPM ? 'BIGGEST SAVING' : (p.days || 0) === minDays ? 'TRY IT' : p.popular ? 'POPULAR' : ''
    const tone = (b) => b === 'BIGGEST SAVING' ? 'pp-t3' : b === 'POPULAR' ? 'pp-t2' : 'pp-t1'
    const hasLifetime = subActive && lifetime && currentPlanId === lifetime.id
    const ownsLong = subActive && (() => { const c = plans.find(p => p.id === currentPlanId); return c && c.days >= 365 })()
    const showSticky = featured && !ownsLong && !isCurrent(featured)
    const durLabel = (p) => { const d = p.days || 0; if (d >= 365 * 20) return 'Forever'; if (d >= 360) { const y = Math.round(d / 365); return y + ' year' + (y > 1 ? 's' : '') } if (d >= 28) { const m = Math.round(d / 30); return m + ' month' + (m > 1 ? 's' : '') } return d + ' days' }
    // signed out: buying needs a login first
    const buy = (p) => u ? `data-web="/plans?buy=${encodeURIComponent(p.id)}"` : 'data-go="/login"'
    const qr = (p) => u ? `data-web="/plans?qr=${encodeURIComponent(p.id)}"` : 'data-go="/login"'

    if (!paid.length) return `<div class="pp-root"><div class="pp-top">Premium Plans</div><div style="padding:40px 20px;text-align:center;color:#6B8285">Loading plans…</div></div>`

    return `<div class="pp-root">
      <div class="pp-top"><button class="pp-iconbtn" data-tab-go="home" aria-label="Back">${Ic.back}</button>Premium Plans<span class="pp-sp"></span><a class="pp-help" data-wa href="#">${Ic.help}Help</a></div>
      <section class="pp-hero">
        <div class="pp-crown">${Ic.crownW}</div>
        <h1>Teach smarter.<br><em>Unlock everything.</em></h1>
        <p>Every lesson plan, book and chapter you need for your class, ready in one tap.</p>
        <div class="pp-stats"><div class="pp-stat"><b>10,000+</b><span>Lesson Plans</span></div><div class="pp-stat"><b>85+</b><span>Books</span></div><div class="pp-stat"><b>1000+</b><span>Chapters</span></div></div>
        <div class="pp-social"><span class="pp-avs"><i></i><i></i><i></i></span>Trusted by teachers across Odisha</div>
      </section>
      <div class="pp-wrap">
        ${offerLive && featured ? `<div class="pp-offer"><div class="pp-offic">${Ic.boltW}</div><div><b>${esc(st.offer.name || 'Special Offer')}</b><small>${esc(featured.name)} plan at ₹${fmt(priceOf(featured))}${offerEnds ? ' · Ends ' + esc(offerEnds) : ''}</small></div>${savingsOf(featured) > 0 ? `<span class="pp-tag">₹${fmt(savingsOf(featured))} OFF</span>` : ''}</div>` : ''}
        ${featured ? `<div class="pp-feat"${offerLive ? '' : ' style="margin-top:-36px"'}>
          <div class="pp-ribbon">${Ic.star}${offerLive && st.offer.name ? 'MOST CHOSEN · ' + esc(String(st.offer.name).toUpperCase()) : 'MOST CHOSEN'}</div>
          <div class="pp-featin">
            <div class="pp-fh"><div><h2>${esc(featured.name)}</h2><div class="pp-fsub">${featured.days} days full access</div>
              ${savingsOf(featured) > 0 ? `<div style="margin-top:8px"><span class="pp-chip pp-chipg">${tick(12, '#047857', 3)}You save ₹${fmt(savingsOf(featured))}</span></div>` : ''}</div>
              <div class="pp-price">${wasOf(featured) > priceOf(featured) ? `<s>₹${fmt(wasOf(featured))}</s>` : ''}<div class="pp-big">₹${fmt(priceOf(featured))}</div><div class="pp-per">per year</div></div></div>
            <div class="pp-daybox"><div class="pp-dayn">₹${perDay(featured)}</div><span>a day. <b>Less than a cup of tea</b> for a full year of ready lesson plans.</span></div>
            ${included.length ? `<ul class="pp-flist">${included.slice(0, 4).map(f => `<li>${tick(15)}${esc(f)}</li>`).join('')}</ul>` : ''}
            ${isCurrent(featured) ? `<div class="pp-cur" style="background:#ECFDF5;border:1px solid #A7F3D0;color:#047857">${Ic.cur}Your Current Plan</div>`
              : hasLifetime ? `<div class="pp-cur" style="background:#F1F5F9;border:1px solid #E2E8F0;color:#64748B">Not needed — you have Lifetime</div>`
              : `<button class="pp-btn pp-btnp tap" ${buy(featured)}>${Ic.boltW}Get ${esc(featured.name)} for ₹${fmt(priceOf(featured))}</button>
                 <button class="pp-btn pp-btnq tap" ${qr(featured)}>${Ic.qr}Pay by QR Code</button>
                 <div class="pp-upi">UPI · Google Pay · PhonePe · Paytm · BHIM</div>
                 <div class="pp-guar"><span>${tick(13, '#059669', 2.5)}Instant activation</span><span><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2.5" stroke-linecap="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>100% secure</span></div>`}
          </div></div>` : ''}
        ${more.length ? `<div class="pp-st"><h3>More plans</h3><button class="pp-cmpbtn tap" data-pp-cmp><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#0F766E" stroke-width="2.2" stroke-linecap="round"><path d="M4 6h16M4 12h16M4 18h16"/></svg>Compare plans</button></div>` : ''}
        ${more.map((p, i) => { const b = badgeFor(p), [g, svg] = planIcon(p); return `<div class="pp-plan ${i === 0 ? 'pp-hl' : ''}">
          <div class="pp-pr"><div class="pp-pi" style="background:${g}">${svg}</div>
            <div class="pp-pn"><b>${esc(p.name)}${b ? `<span class="pp-tiny ${tone(b)}">${b}</span>` : ''}</b><small>${p.days} days · ${p.days <= 31 ? 'start small' : '₹' + perMonth(p) + '/month'}</small></div>
            <div class="pp-pp">${wasOf(p) > priceOf(p) ? `<s>₹${fmt(wasOf(p))}</s>` : ''}<div class="pp-v">₹${fmt(priceOf(p))}</div></div></div>
          ${isCurrent(p) ? `<div class="pp-pa"><div class="pp-save" style="flex:1;justify-content:center">${tick(13, '#059669', 3)}Your Current Plan</div></div>`
            : hasLifetime ? `<div class="pp-pa"><div class="pp-save" style="flex:1;justify-content:center;background:#F1F5F9;color:#64748B">Not needed</div></div>`
            : `<div class="pp-pa">${savingsOf(p) > 0 ? `<div class="pp-save">${tick(13, '#059669', 3)}You save ₹${fmt(savingsOf(p))}</div>` : ''}<button class="pp-mini pp-miniq tap" ${qr(p)} aria-label="Pay by QR">${Ic.qr}QR</button><button class="pp-mini pp-minip tap" ${buy(p)}>Upgrade</button></div>`}
        </div>` }).join('')}
        ${lifetime ? `<div class="pp-life">
          <div class="pp-pr" style="position:relative;z-index:1"><div class="pp-pi" style="background:linear-gradient(145deg,#FFE08A,#F59E0B)"><svg width="22" height="22" viewBox="0 0 24 24" fill="#fff"><path d="M3 8l4.5 3.5L12 5l4.5 6.5L21 8l-2 10H5L3 8z"/></svg></div>
            <div class="pp-pn"><b style="color:#fff">${esc(lifetime.name)} <span class="pp-tiny" style="background:#FCD34D;color:#78350F">PAY ONCE</span></b><small style="color:#C7D2FE">Forever access · no renewal ever</small></div>
            <div class="pp-pp">${wasOf(lifetime) > priceOf(lifetime) ? `<s style="color:#A5B4FC">₹${fmt(wasOf(lifetime))}</s>` : ''}<div class="pp-v" style="color:#FFE08A">₹${fmt(priceOf(lifetime))}</div></div></div>
          ${isCurrent(lifetime) ? `<div class="pp-cur" style="position:relative;z-index:1">${Ic.cur}Your Current Plan</div>`
            : `<div class="pp-pa" style="position:relative;z-index:1"><div style="flex:1"></div><button class="pp-mini pp-miniq tap" ${qr(lifetime)}>${Ic.qr}QR</button><button class="pp-mini pp-minip tap" ${buy(lifetime)}>Upgrade</button></div>`}
        </div>` : ''}
        ${included.length ? `<div class="pp-st"><h3>Included in every Premium plan</h3></div><div class="pp-inc"><ul>${included.map(f => `<li><span class="pp-ck">${tick(11, '#0F766E', 3.5)}</span>${esc(f)}</li>`).join('')}</ul></div>` : ''}
        ${isFreeUser && freePlan ? `<div class="pp-free"><div class="pp-pi" style="width:36px;height:36px;background:#EEF4F3"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#6B8285" stroke-width="2.2" stroke-linecap="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg></div><div><b>Free</b><small>Browse curriculum &amp; sample lessons</small></div><span class="pp-ok">₹0 · Active</span></div>` : ''}
        <div class="pp-trust">
          <div class="pp-tr"><div><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#0F766E" stroke-width="2.2" stroke-linecap="round"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3z"/><path d="M9 12l2 2 4-4"/></svg></div><b>Secure</b>Razorpay, bank-grade</div>
          <div class="pp-tr"><div><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#0F766E" stroke-width="2.2" stroke-linecap="round"><path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z"/></svg></div><b>Instant</b>Access right after payment</div>
          <div class="pp-tr"><div><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#0F766E" stroke-width="2.2" stroke-linecap="round"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/></svg></div><b>All methods</b>UPI, cards, wallets</div>
        </div>
        <div class="pp-faq">${FAQ.map(([q, a], i) => `<div class="pp-faqitem"><button class="pp-faqq" data-pp-faq="${i}"><span>${q}</span><span style="transform:${st.faq === i ? 'rotate(180deg)' : 'none'};transition:transform .2s">${Ic.chev}</span></button>${st.faq === i ? `<div class="pp-faqa">${a}</div>` : ''}</div>`).join('')}</div>
        <a class="pp-wa" data-wa href="#">${Ic.wa}<div><b>Need help choosing?</b><small>Chat with us on WhatsApp</small></div></a>
      </div>
      ${st.compare ? `<div class="pp-sheetbg" data-pp-close><div class="pp-sheet">
        <div class="pp-sheeth"><b>Compare plans</b><button class="pp-x" data-pp-close aria-label="Close"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#3F5B5E" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
        <p class="pp-sheetnote">Every premium plan unlocks the <b>same content</b> — the only difference is how long you get it and the price. Tap a plan to continue.</p>
        <div class="pp-ctbl"><div class="pp-ctr pp-cthead"><span>Plan</span><span>Length</span><span>Price</span><span>/mo</span></div>
          ${paid.slice().sort((a, b) => (a.days || 0) - (b.days || 0)).map(p => { const cur = isCurrent(p); return `<button class="pp-ctr pp-ctrow ${p === featured ? 'pp-ctfeat' : ''}" ${cur ? 'disabled' : buy(p)}><span class="pp-ctn">${esc(p.name)}${cur ? '<em class="pp-ctcur">Current</em>' : ''}${p === featured && !cur ? '<em class="pp-ctbest">Most chosen</em>' : ''}</span><span>${durLabel(p)}</span><span class="pp-ctp">₹${fmt(priceOf(p))}</span><span>${p.days >= 365 * 20 ? 'once' : '₹' + perMonth(p)}</span></button>` }).join('')}
        </div>
        ${included.length ? `<div class="pp-sheetfeat"><b>In every plan</b><ul>${included.slice(0, 8).map(f => `<li>${tick(11, '#0F766E', 3.5)}${esc(f)}</li>`).join('')}</ul></div>` : ''}
      </div></div>` : ''}
      ${showSticky ? `<div class="pp-sticky"><div class="pp-sl"><small>Most chosen · ${esc(featured.name)}</small><b>₹${fmt(priceOf(featured))}${wasOf(featured) > priceOf(featured) ? `<s>₹${fmt(wasOf(featured))}</s>` : ''}</b></div><button class="pp-mini pp-minip tap" style="padding:13px 20px;font-size:15px" ${buy(featured)}>${Ic.boltW}Upgrade Now</button></div>` : ''}
    </div>`
  }

  // FAQ accordion and compare sheet
  document.addEventListener('click', (e) => {
    const f = e.target.closest('[data-pp-faq]'), c = e.target.closest('[data-pp-cmp]'), x = e.target.closest('[data-pp-close]')
    if (!f && !c && !x) return
    if (x && e.target.closest('.pp-sheet') && !e.target.closest('.pp-x')) return
    if (f) { const i = +f.dataset.ppFaq; st.faq = st.faq === i ? -1 : i } else if (c) st.compare = true; else st.compare = false
    if (window.LGHub && LGHub.rerenderPremium) LGHub.rerenderPremium()
  })
})()
