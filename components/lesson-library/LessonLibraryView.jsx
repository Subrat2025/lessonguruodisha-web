'use client'
// Lesson Plans library: Class → Subject → Chapter → Period (Balvatika – Class 8),
// plus Class 9 & 10 which open the existing lesson plans.
// State lives in the URL (/lesson-plans?c=&s=&ch=&p=) so the phone's back button
// steps back one level. A period opens in a full-screen reader (shadow DOM, so the
// lesson's own CSS stays inside).
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { toast } from 'sonner'
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, Lock, Loader2, Sparkles, Clock, BookOpen, Crown } from 'lucide-react'

const PATH = '/lesson-plans'
let INDEX_CACHE = null

const CLASS_LOOK = {
  balvatika: { emoji: '🧸', bg: '#FDF2F8', ring: '#FBCFE8', dot: '#EC4899' },
  'class-1': { emoji: '🎒', bg: '#EFF6FF', ring: '#BFDBFE', dot: '#3B82F6' },
  'class-2': { emoji: '✏️', bg: '#ECFEFF', ring: '#A5F3FC', dot: '#06B6D4' },
  'class-3': { emoji: '📗', bg: '#F5F3FF', ring: '#DDD6FE', dot: '#8B5CF6' },
  'class-4': { emoji: '🔭', bg: '#EEF2FF', ring: '#C7D2FE', dot: '#6366F1' },
  'class-5': { emoji: '🌍', bg: '#F0FDF4', ring: '#BBF7D0', dot: '#22C55E' },
  'class-6': { emoji: '🔬', bg: '#FFF7ED', ring: '#FED7AA', dot: '#F97316' },
  'class-7': { emoji: '🧪', bg: '#FEFCE8', ring: '#FDE68A', dot: '#EAB308' },
  'class-8': { emoji: '🚀', bg: '#FFF1F2', ring: '#FECDD3', dot: '#F43F5E' },
}
const SUBJECT_LOOK = {
  odia: { emoji: '📖', from: '#F43F5E', to: '#EC4899', soft: '#FFE4E6' },
  english: { emoji: '🔤', from: '#3B82F6', to: '#6366F1', soft: '#DBEAFE' },
  math: { emoji: '🔢', from: '#F59E0B', to: '#F97316', soft: '#FEF3C7' },
  evs: { emoji: '🌳', from: '#10B981', to: '#22C55E', soft: '#D1FAE5' },
  science: { emoji: '🔬', from: '#06B6D4', to: '#0EA5E9', soft: '#CFFAFE' },
  social: { emoji: '🏛️', from: '#EA580C', to: '#D97706', soft: '#FFEDD5' },
  hindi: { emoji: '🪔', from: '#8B5CF6', to: '#A855F7', soft: '#EDE9FE' },
  sanskrit: { emoji: '🕉️', from: '#F97316', to: '#EF4444', soft: '#FFEDD5' },
  art: { emoji: '🎨', from: '#D946EF', to: '#EC4899', soft: '#FAE8FF' },
  pe: { emoji: '⚽', from: '#84CC16', to: '#16A34A', soft: '#ECFCCB' },
  vocational: { emoji: '🛠️', from: '#475569', to: '#6366F1', soft: '#E2E8F0' },
}
const KIND_CHIP = {
  prep: ['ପ୍ରସ୍ତୁତି', '#0EA5E9'], revision: ['ପୁନରାବୃତ୍ତି', '#8B5CF6'], unit: ['ୟୁନିଟ୍', '#10B981'], extra: ['ଅତିରିକ୍ତ', '#F59E0B'],
}
const OD = (n) => String(n).replace(/[0-9]/g, (d) => '୦୧୨୩୪୫୬୭୮୯'[d])

const readQuery = () => {
  if (typeof window === 'undefined') return {}
  const q = new URLSearchParams(window.location.search)
  return { c: q.get('c') || '', s: q.get('s') || '', ch: q.get('ch') || '', p: q.get('p') ? parseInt(q.get('p'), 10) : 0 }
}
const token = () => { try { return localStorage.getItem('em_token') } catch { return null } }

export default function LessonLibraryView({ user, go, setContext }) {
  const [index, setIndex] = useState(INDEX_CACHE)
  const [q, setQ] = useState(readQuery)
  const [chapter, setChapter] = useState(null)
  const [err, setErr] = useState('')
  const premium = !!user && (user.role === 'admin' || (user.subscription?.status === 'active' && user.subscription?.expiryDate && new Date(user.subscription.expiryDate) > new Date()))

  // URL <-> state
  const nav = useCallback((next) => {
    const sp = new URLSearchParams()
    if (next.c) sp.set('c', next.c)
    if (next.s) sp.set('s', next.s)
    if (next.ch) sp.set('ch', next.ch)
    if (next.p) sp.set('p', String(next.p))
    const url = PATH + (sp.toString() ? '?' + sp : '')
    try { window.history.pushState({ view: 'lesson-library' }, '', url) } catch {}
    setQ({ c: next.c || '', s: next.s || '', ch: next.ch || '', p: next.p || 0 })
    if (!next.p) window.scrollTo({ top: 0, behavior: 'instant' })
  }, [])
  useEffect(() => {
    const onPop = () => { if (window.location.pathname === PATH) setQ(readQuery()) }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  useEffect(() => {
    if (INDEX_CACHE) return
    fetch('/api/lesson-library').then((r) => r.json()).then((d) => { INDEX_CACHE = d; setIndex(d) }).catch(() => setErr('Could not load lesson plans. Check your internet and try again.'))
  }, [])
  useEffect(() => {
    if (!q.ch) { setChapter(null); return }
    if (chapter?.id === q.ch) return
    setChapter(null)
    fetch('/api/lesson-library/ch/' + q.ch).then((r) => r.json()).then((d) => setChapter(d.error ? null : d)).catch(() => toast.error('Could not load the chapter'))
  }, [q.ch]) // eslint-disable-line react-hooks/exhaustive-deps

  const cls = useMemo(() => index?.classes.find((c) => c.id === q.c), [index, q.c])
  const subject = useMemo(() => cls?.subjects.find((s) => s.id === q.s), [cls, q.s])

  const openOld = async (label) => {
    try {
      const d = await fetch('/api/classes').then((r) => r.json())
      const c = (d.classes || []).find((x) => x.name === label)
      if (c && setContext) { setContext({ class: c }); go('books'); return }
    } catch {}
    go('classes')
  }

  const back = () => window.history.back()

  if (err) return <Shell><p className="p-6 text-center text-slate-600">{err}</p></Shell>
  if (!index) return <Shell><div className="py-24 grid place-items-center"><Loader2 className="w-8 h-8 animate-spin text-indigo-500" /></div></Shell>

  // ---------- Step 4/5: chapter (periods) + reader ----------
  if (q.ch) {
    const look = SUBJECT_LOOK[chapter?.subjectKind] || SUBJECT_LOOK.odia
    return (
      <Shell>
        <Hero onBack={back} from={look.from} to={look.to}
          kicker={chapter ? `${chapter.className} · ${chapter.subject}` : ''}
          title={chapter?.title || '…'}
          chips={chapter ? [`📅 ${chapter.periods.length} ପିରିଅଡ୍`, premium ? '👑 Premium' : '🎁 ପିରିଅଡ୍ ୧ ମାଗଣା'] : []} />
        {!chapter ? <div className="py-16 grid place-items-center"><Loader2 className="w-7 h-7 animate-spin text-indigo-500" /></div> : (
          <div className="relative z-10 px-4 -mt-6 space-y-2.5 pb-28">
            {chapter.periods.map((p) => {
              const open = premium || chapter.freePeriods.includes(p.n)
              return (
                <button key={p.n} onClick={() => nav({ ...q, p: p.n })}
                  className="w-full text-left bg-white rounded-2xl p-3.5 flex gap-3 items-start shadow-[0_6px_18px_rgba(15,23,42,.07)] ring-1 ring-slate-100 active:scale-[.99] transition">
                  <span className="shrink-0 grid place-items-center w-12 h-12 rounded-2xl text-white font-extrabold text-lg"
                    style={{ background: `linear-gradient(135deg, ${look.from}, ${look.to})` }}>{p.n}</span>
                  <span className="flex-1 min-w-0">
                    <span className="flex items-center gap-1.5 text-[11px] font-bold" style={{ color: look.from }}>
                      ପିରିଅଡ୍ {OD(p.n)}
                      {p.mins && <span className="inline-flex items-center gap-0.5 text-slate-400 font-semibold"><Clock className="w-3 h-3" />{p.mins}</span>}
                      {!premium && chapter.freePeriods.includes(p.n) && <span className="ml-auto px-1.5 py-[1px] rounded-full bg-emerald-500 text-white text-[9px] font-extrabold">FREE</span>}
                    </span>
                    <span className="block mt-0.5 text-[14.5px] font-semibold text-slate-800 leading-snug">{p.topic || '—'}</span>
                    {p.lo?.length > 0 && <span className="mt-1.5 flex flex-wrap gap-1">{p.lo.slice(0, 3).map((c) => <span key={c} className="px-1.5 py-[1px] rounded-md text-[10px] font-bold" style={{ background: look.soft, color: '#334155' }}>{c}</span>)}</span>}
                  </span>
                  <span className="shrink-0 self-center grid place-items-center w-8 h-8 rounded-full" style={{ background: open ? look.soft : '#F1F5F9' }}>
                    {open ? <ArrowRight className="w-4 h-4 text-slate-700" /> : <Lock className="w-3.5 h-3.5 text-slate-500" />}
                  </span>
                </button>
              )
            })}
          </div>
        )}
        {chapter && q.p > 0 && <Reader key={chapter.id + q.p} chapter={chapter} n={q.p} user={user} premium={premium} look={look}
          onBack={back} onGo={(n) => { try { window.history.replaceState({ view: 'lesson-library' }, '', `${PATH}?c=${q.c}&s=${q.s}&ch=${q.ch}&p=${n}`) } catch {} setQ({ ...q, p: n }) }}
          onLogin={() => go('login')} onPlans={() => go('plans')} />}
      </Shell>
    )
  }

  // ---------- Step 3: chapters ----------
  if (cls && subject) {
    const look = SUBJECT_LOOK[subject.kind] || SUBJECT_LOOK.odia
    let no = 0
    return (
      <Shell>
        <Hero onBack={back} from={look.from} to={look.to} kicker={`${cls.name} · ${cls.label}`} title={subject.name}
          chips={[`📚 ${subject.chapters.length} ଅଧ୍ୟାୟ`, `📅 ${subject.periods} ପିରିଅଡ୍`]} emoji={look.emoji} />
        <div className="relative z-10 px-4 -mt-6 space-y-2.5 pb-28">
          {subject.chapters.map((ch) => {
            const chip = KIND_CHIP[ch.kind]
            if (!chip) no += 1
            return (
              <button key={ch.id} onClick={() => nav({ c: cls.id, s: subject.id, ch: ch.id })}
                className="w-full text-left bg-white rounded-2xl p-3.5 flex gap-3 items-center shadow-[0_6px_18px_rgba(15,23,42,.07)] ring-1 ring-slate-100 active:scale-[.99] transition">
                <span className="shrink-0 grid place-items-center w-11 h-11 rounded-xl font-extrabold text-[15px]"
                  style={chip ? { background: chip[1] + '1A', color: chip[1] } : { background: look.soft, color: look.from }}>
                  {chip ? '★' : OD(no)}
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block text-[14.5px] font-bold text-slate-800 leading-snug">{ch.title}</span>
                  <span className="mt-1 flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                    {chip && <span className="px-1.5 py-[1px] rounded-full text-white text-[10px]" style={{ background: chip[1] }}>{chip[0]}</span>}
                    📅 {OD(ch.periods)} ପିରିଅଡ୍
                  </span>
                </span>
                <span className="shrink-0 grid place-items-center w-8 h-8 rounded-full" style={{ background: look.soft }}><ArrowRight className="w-4 h-4 text-slate-700" /></span>
              </button>
            )
          })}
        </div>
      </Shell>
    )
  }

  // ---------- Step 2: subjects ----------
  if (cls) {
    const cl = CLASS_LOOK[cls.id] || CLASS_LOOK['class-1']
    return (
      <Shell>
        <Hero onBack={back} from="#4F46E5" to="#9333EA" kicker={cls.label} title={cls.name}
          chips={[`📘 ${cls.subjects.length} ବିଷୟ`, `📚 ${cls.chapters} ଅଧ୍ୟାୟ`, `📅 ${cls.periods} ପିରିଅଡ୍`]} emoji={cl.emoji} />
        <div className="relative z-10 px-4 -mt-6 grid grid-cols-1 gap-3 pb-28">
          {cls.subjects.map((s) => {
            const look = SUBJECT_LOOK[s.kind] || SUBJECT_LOOK.odia
            return (
              <button key={s.id} onClick={() => nav({ c: cls.id, s: s.id })}
                className="relative w-full text-left rounded-3xl p-3 pr-4 flex items-center gap-3.5 bg-white shadow-[0_8px_22px_rgba(15,23,42,.08)] ring-1 ring-slate-100 active:scale-[.99] transition overflow-hidden">
                <span className="absolute inset-y-0 right-0 w-1/2 opacity-60" style={{ background: `linear-gradient(90deg, transparent, ${look.soft})` }} />
                {/* book-cover tile */}
                <span className="relative shrink-0 w-[72px] h-[92px] rounded-2xl grid place-items-center text-[34px] shadow-md"
                  style={{ background: `linear-gradient(150deg, ${look.from}, ${look.to})` }}>
                  <span className="absolute left-1.5 top-2 bottom-2 w-[3px] rounded-full bg-white/40" />
                  {look.emoji}
                </span>
                <span className="relative flex-1 min-w-0">
                  <span className="block text-[16px] font-extrabold text-slate-800 leading-snug">{s.name}</span>
                  <span className="block text-[12px] font-semibold text-slate-500 mt-0.5">{s.tag}</span>
                  <span className="mt-2 flex flex-wrap gap-1.5 text-[10.5px] font-bold">
                    <span className="px-2 py-0.5 rounded-full" style={{ background: look.soft, color: '#334155' }}>📚 {OD(s.chapters.length)} ଅଧ୍ୟାୟ</span>
                    <span className="px-2 py-0.5 rounded-full" style={{ background: look.soft, color: '#334155' }}>📅 {OD(s.periods)} ପିରିଅଡ୍</span>
                  </span>
                </span>
                <span className="relative shrink-0 grid place-items-center w-10 h-10 rounded-full bg-white shadow ring-1 ring-slate-100"><ArrowRight className="w-5 h-5 text-slate-700" /></span>
              </button>
            )
          })}
        </div>
      </Shell>
    )
  }

  // ---------- Step 1: classes ----------
  const totalP = index.classes.reduce((a, c) => a + c.periods, 0)
  const totalC = index.classes.reduce((a, c) => a + c.chapters, 0)
  return (
    <Shell>
      <Hero onBack={() => go('home')} from="#4F46E5" to="#DB2777" kicker="Lesson Guru Odisha" title="ପାଠ ଯୋଜନା · Lesson Plans"
        sub="ଶ୍ରେଣୀ → ବିଷୟ → ଅଧ୍ୟାୟ → ପିରିଅଡ୍ ଅନୁସାରେ ପଞ୍ଚପଦୀ ପାଠ ଯୋଜନା, CG · Competency · LO ସହ"
        chips={[`🏫 ${index.classes.length + 2} ଶ୍ରେଣୀ`, `📚 ${totalC}+ ଅଧ୍ୟାୟ`, `📅 ${totalP.toLocaleString('en-IN')}+ ପିରିଅଡ୍`]} emoji="📚" />
      <div className="relative z-10 px-4 -mt-6 space-y-4 pb-28">
        {index.classes.map((c) => {
          const cl = CLASS_LOOK[c.id] || CLASS_LOOK['class-1']
          return (
            <ClassCard key={c.id} look={cl} title={c.name} sub={c.label}
              meta={`${OD(c.subjects.length)} ବିଷୟ · ${OD(c.chapters)} ଅଧ୍ୟାୟ`} onClick={() => nav({ c: c.id })} />
          )
        })}
        <ClassCard look={{ emoji: '🎓', bg: '#F0F9FF', ring: '#BAE6FD', dot: '#0284C7' }} title="ନବମ ଶ୍ରେଣୀ" sub="Class 9" meta="5E ପାଠ ଯୋଜନା" onClick={() => openOld('Class 9')} />
        <ClassCard look={{ emoji: '🏆', bg: '#FAF5FF', ring: '#E9D5FF', dot: '#9333EA' }} title="ଦଶମ ଶ୍ରେଣୀ" sub="Class 10" meta="5E ପାଠ ଯୋଜନା" onClick={() => openOld('Class 10')} />
      </div>
    </Shell>
  )
}

function Shell({ children }) {
  return <div className="min-h-screen bg-[#F6F7FB]" style={{ fontFamily: '"Noto Sans Oriya","Noto Sans Devanagari",Inter,sans-serif' }}>{children}</div>
}

function Hero({ onBack, from, to, kicker, title, sub, chips = [], emoji }) {
  return (
    <div className="relative overflow-hidden px-4 pt-4 pb-10 text-white" style={{ background: `linear-gradient(135deg, ${from}, ${to})` }}>
      <span className="absolute -right-8 -top-10 w-40 h-40 rounded-full bg-white/10" />
      <span className="absolute right-10 bottom-2 w-16 h-16 rounded-full bg-white/10" />
      <div className="relative flex items-center gap-2">
        <button onClick={onBack} aria-label="Back" className="grid place-items-center w-9 h-9 rounded-full bg-white/20 active:bg-white/30"><ArrowLeft className="w-5 h-5" /></button>
        <span className="text-[12px] font-semibold text-white/85 truncate">{kicker}</span>
      </div>
      <div className="relative mt-3 flex items-start gap-3">
        {emoji && <span className="shrink-0 grid place-items-center w-14 h-14 rounded-2xl bg-white/20 text-3xl">{emoji}</span>}
        <div className="min-w-0">
          <h1 className="text-[21px] font-extrabold leading-tight">{title}</h1>
          {sub && <p className="mt-1 text-[12.5px] text-white/85 leading-snug">{sub}</p>}
        </div>
      </div>
      {chips.length > 0 && <div className="relative mt-3 flex flex-wrap gap-1.5">{chips.map((c) => <span key={c} className="px-2.5 py-1 rounded-full bg-white/20 text-[11.5px] font-bold">{c}</span>)}</div>}
    </div>
  )
}

function ClassCard({ look, title, sub, meta, onClick }) {
  return (
    <button onClick={onClick} className="relative w-full text-left pt-4 active:scale-[.99] transition">
      <span className="flex items-center gap-3 rounded-[26px] pl-[104px] pr-4 py-5 shadow-[0_10px_24px_rgba(15,23,42,.08)]" style={{ background: look.bg, border: `1.5px solid ${look.ring}` }}>
        <span className="flex-1 min-w-0">
          <span className="block text-[19px] font-extrabold text-slate-800 leading-tight">{title}</span>
          <span className="block text-[13px] text-slate-500 mt-0.5">{sub}</span>
          <span className="inline-block mt-1.5 text-[11px] font-bold px-2 py-0.5 rounded-full bg-white/80" style={{ color: look.dot }}>{meta}</span>
        </span>
        <span className="shrink-0 grid place-items-center w-11 h-11 rounded-full bg-white shadow ring-1 ring-black/5"><ArrowRight className="w-5 h-5 text-slate-700" /></span>
      </span>
      {/* character bubble rising above the card */}
      <span className="absolute left-4 top-0 grid place-items-center w-[78px] h-[78px] rounded-full text-[44px] shadow-lg"
        style={{ background: `radial-gradient(circle at 35% 30%, #fff, ${look.ring})`, border: '3px solid #fff' }}>{look.emoji}</span>
    </button>
  )
}

// ---------- full-screen reader for one period ----------
function Reader({ chapter, n, user, premium, look, onBack, onGo, onLogin, onPlans }) {
  const hostRef = useRef(null)
  const [state, setState] = useState({ loading: true, locked: false, html: '' })
  const total = chapter.periods.length
  const idx = chapter.periods.findIndex((p) => p.n === n)
  const prev = idx > 0 ? chapter.periods[idx - 1].n : null
  const next = idx >= 0 && idx < total - 1 ? chapter.periods[idx + 1].n : null
  const open = premium || chapter.freePeriods.includes(n)

  useEffect(() => {
    document.documentElement.classList.add('lg-reader-open')
    return () => document.documentElement.classList.remove('lg-reader-open')
  }, [])
  useEffect(() => {
    if (!user) { setState({ loading: false, locked: 'login', html: '' }); return }
    if (!open) { setState({ loading: false, locked: 'premium', html: '' }); return }
    let alive = true
    setState({ loading: true, locked: false, html: '' })
    const t = token()
    fetch(`/api/lesson-library/ch/${chapter.id}/p/${n}`, { headers: t ? { Authorization: `Bearer ${t}` } : {} })
      .then(async (r) => {
        if (!alive) return
        if (r.status === 401) return setState({ loading: false, locked: 'login', html: '' })
        if (r.status === 402) return setState({ loading: false, locked: 'premium', html: '' })
        if (!r.ok) throw new Error('HTTP ' + r.status)
        setState({ loading: false, locked: false, html: await r.text() })
      })
      .catch(() => alive && (toast.error('Could not open this period'), setState({ loading: false, locked: false, html: '' })))
    return () => { alive = false }
  }, [chapter.id, n, user, open])

  // render the lesson inside a shadow root so its CSS cannot touch the site
  useEffect(() => {
    const host = hostRef.current
    if (!host || !state.html) return
    const root = host.shadowRoot || host.attachShadow({ mode: 'open' })
    const doc = new DOMParser().parseFromString(state.html, 'text/html')
    const css = [...doc.querySelectorAll('style')].map((s) => s.textContent).join('\n')
      .replace(/@font-face\s*{[^}]*}/g, '').replace(/:root\s*{/g, ':host{').replace(/(^|})\s*body\s*{/g, '$1 .lg-body{')
    const main = doc.querySelector('main')
    // no blank school / teacher / date line; CG, Competency and LO show only their
    // codes until the arrow is tapped
    if (main) main.querySelectorAll('.diary-fill').forEach((el) => el.remove())
    const extra = `
.diary-fill{display:none!important}
.align-cg,.align-c,.align-lo{cursor:pointer;-webkit-tap-highlight-color:transparent}
.align-cg ul.lg-official,.align-c ul.lg-official,.align-lo ul.lg-official{display:none}
.align-cg.lg-open ul.lg-official,.align-c.lg-open ul.lg-official,.align-lo.lg-open ul.lg-official{display:block}
.lg-arrow{float:right;display:inline-grid;place-items:center;width:28px;height:28px;margin:-2px -4px 0 6px;border-radius:50%;background:rgba(15,23,42,.06);transition:transform .2s}
.lg-arrow svg{width:16px;height:16px;stroke:#334155}
.lg-open .lg-arrow{transform:rotate(180deg)}`
    root.innerHTML = `<style>${css}\n:host{display:block}.lg-body{background:#fff}${extra}</style><div class="lg-body"><main class="container">${main ? main.innerHTML : ''}</main></div>`
    root.querySelectorAll('.align-cg,.align-c,.align-lo').forEach((card) => {
      if (!card.querySelector('ul.lg-official')) return
      const a = document.createElement('span')
      a.className = 'lg-arrow'
      a.setAttribute('role', 'button')
      a.setAttribute('aria-label', 'Show details')
      a.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>'
      card.insertBefore(a, card.firstChild)
      card.addEventListener('click', () => {
        const open = card.classList.toggle('lg-open')
        a.setAttribute('aria-label', open ? 'Hide details' : 'Show details')
      })
    })
    host.closest('#lg-reader')?.scrollTo({ top: 0 })
  }, [state.html])


  const node = (
    <div id="lg-reader" className="fixed inset-0 z-[70] overflow-y-auto bg-[#F6F7FB]" style={{ fontFamily: '"Noto Sans Oriya","Noto Sans Devanagari",Inter,sans-serif' }}>
      <div className="lg-reader-bar sticky top-0 z-10 text-white px-3 py-2.5 flex items-center gap-2 shadow-md" style={{ background: `linear-gradient(135deg, ${look.from}, ${look.to})` }}>
        <button onClick={onBack} aria-label="Back" className="grid place-items-center w-9 h-9 rounded-full bg-white/20"><ArrowLeft className="w-5 h-5" /></button>
        <div className="flex-1 min-w-0">
          <div className="text-[11px] text-white/85 truncate">{chapter.title}</div>
          <div className="text-[15px] font-extrabold">ପିରିଅଡ୍ {OD(n)} / {OD(total)}</div>
        </div>
      </div>

      <div className="lg-reader-body pb-24">
        {state.loading && <div className="py-24 grid place-items-center"><Loader2 className="w-8 h-8 animate-spin text-indigo-500" /></div>}
        {state.locked && (
          <div className="m-4 rounded-3xl p-6 text-center text-white shadow-xl" style={{ background: 'linear-gradient(150deg,#4F46E5,#9333EA 60%,#DB2777)' }}>
            <div className="mx-auto grid place-items-center w-16 h-16 rounded-2xl bg-white/20 text-3xl">{state.locked === 'login' ? '🔐' : '👑'}</div>
            <h2 className="mt-3 text-[19px] font-extrabold">{state.locked === 'login' ? 'Login କରନ୍ତୁ' : 'Premium ପାଠ ଯୋଜନା'}</h2>
            <p className="mt-1.5 text-[13px] text-white/90 leading-relaxed">
              {state.locked === 'login' ? 'ପାଠ ଯୋଜନା ଦେଖିବା ପାଇଁ ଆପଣଙ୍କ Lesson Guru account ରେ login କରନ୍ତୁ।' : 'ପ୍ରତ୍ୟେକ ଅଧ୍ୟାୟର ପିରିଅଡ୍ ୧ ମାଗଣା। ସବୁ ପିରିଅଡ୍, CG · Competency · LO ପାଇଁ Premium ନିଅନ୍ତୁ।'}
            </p>
            <div className="mt-4 flex flex-col gap-2">
              <button onClick={state.locked === 'login' ? onLogin : onPlans} className="h-11 rounded-2xl bg-white text-indigo-700 font-extrabold flex items-center justify-center gap-2">
                {state.locked === 'login' ? 'Login' : <><Crown className="w-4 h-4" /> Premium ଦେଖନ୍ତୁ</>}
              </button>
              {state.locked === 'premium' && n !== 1 && <button onClick={() => onGo(1)} className="h-10 rounded-2xl bg-white/15 font-bold text-[13px]">🎁 ମାଗଣା ପିରିଅଡ୍ ୧ ଖୋଲନ୍ତୁ</button>}
            </div>
          </div>
        )}
        <div ref={hostRef} id="lg-lesson-host" />
      </div>

      <div className="lg-reader-bar fixed bottom-0 left-0 right-0 z-10 bg-white/95 backdrop-blur border-t border-slate-200 px-3 py-2.5 flex gap-2" style={{ paddingBottom: 'calc(10px + var(--lg-sab, 0px))' }}>
        <button disabled={!prev} onClick={() => prev && onGo(prev)} className="flex-1 h-11 rounded-2xl bg-slate-100 text-slate-700 font-bold flex items-center justify-center gap-1 disabled:opacity-40"><ChevronLeft className="w-5 h-5" /> ପୂର୍ବ</button>
        <button disabled={!next} onClick={() => next && onGo(next)} className="flex-1 h-11 rounded-2xl text-white font-bold flex items-center justify-center gap-1 disabled:opacity-40" style={{ background: `linear-gradient(135deg, ${look.from}, ${look.to})` }}>ପରବର୍ତ୍ତୀ <ChevronRight className="w-5 h-5" /></button>
      </div>
    </div>
  )
  return typeof document === 'undefined' ? null : createPortal(node, document.body)
}
