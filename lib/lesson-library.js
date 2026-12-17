// Lesson Plans library (Balvatika – Class 8): class → subject → chapter → period.
// Built by scripts/build-lesson-library.py into lib/data/lesson-library/
// (index.json + ch/<id>.json.gz + style.css). Read from disk, cached in memory.
import fs from 'fs'
import path from 'path'
import zlib from 'zlib'

const DIR = path.join(process.cwd(), 'lib', 'data', 'lesson-library')
let INDEX = null
let STYLE = null
const CACHE = new Map() // chapter id -> doc (small LRU)

export function libraryIndex() {
  if (!INDEX) {
    const raw = JSON.parse(fs.readFileSync(path.join(DIR, 'index.json'), 'utf8'))
    // light tree for browsing (no per-period topics)
    const classes = raw.classes.map((c) => ({
      ...c,
      subjects: c.subjects.map((s) => ({
        ...s,
        periods: s.chapters.reduce((a, ch) => a + ch.periods, 0),
        chapters: s.chapters.map(({ topics, ...ch }) => ch),
      })),
    }))
    INDEX = { classes, raw }
  }
  return INDEX
}

export function findChapter(id) {
  if (!/^[a-f0-9]{12}$/.test(id || '')) return null
  for (const c of libraryIndex().raw.classes)
    for (const s of c.subjects)
      for (const ch of s.chapters) if (ch.id === id) return { cls: c, subject: s, chapter: ch }
  return null
}

export function loadChapter(id) {
  if (!findChapter(id)) return null
  if (CACHE.has(id)) return CACHE.get(id)
  const doc = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(DIR, 'ch', id + '.json.gz'))).toString('utf8'))
  CACHE.set(id, doc)
  if (CACHE.size > 60) CACHE.delete(CACHE.keys().next().value)
  return doc
}

function style() {
  if (STYLE == null) STYLE = fs.readFileSync(path.join(DIR, 'style.css'), 'utf8')
  return STYLE
}

const esc = (s) => String(s || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))

// A full HTML page for one period (or the whole chapter), shown in an iframe and printable.
export function periodPage(doc, periods, { title } = {}) {
  const body = periods.map((p) => p.html).join('\n')
  return `<!doctype html><html lang="or"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title || doc.title)}</title>
<style>
@font-face{font-family:'Noto Sans Oriya';src:url('/fonts/NotoSansOriya-400.woff2') format('woff2');font-weight:400;font-display:swap}
@font-face{font-family:'Noto Sans Oriya';src:url('/fonts/NotoSansOriya-700.woff2') format('woff2');font-weight:700;font-display:swap}
@font-face{font-family:'Noto Sans Devanagari';src:url('/fonts/NotoSansDevanagari-400.woff2') format('woff2');font-weight:400;font-display:swap}
@font-face{font-family:'Noto Sans Devanagari';src:url('/fonts/NotoSansDevanagari-700.woff2') format('woff2');font-weight:700;font-display:swap}
${style()}
.jump-bar,.fab-group,.diary-fill{display:none!important}
body{margin:0;background:#fff}
.container{max-width:860px;margin:0 auto;padding:10px 10px 24px}
.period-card{margin:0 0 16px}
ul.lg-official{margin:6px 0 0;padding-left:16px}
ul.lg-official li{margin:3px 0;font-size:13px;line-height:1.5}
ul.lg-official li b{color:#0f172a;margin-right:4px}
@media print{.period-card{break-after:page}.period-card:last-child{break-after:auto}}
</style></head><body><main class="container">${body}</main></body></html>`
}
