'use client'
import React, { useEffect, useState } from 'react'
import { Home, BookOpen, Search, Crown, User as UserIcon } from 'lucide-react'
import { inNativeApp } from '@/lib/in-app'

// Colourful shared bottom navigation. Rendered once at the app root so every
// SPA view (home, lessons, search, premium, profile, admin, lesson/PDF viewer,
// login, create-account) gets the same bar. The centre "Premium" is a raised
// gold button with a PRO badge. Mobile-first, centred at max-width 440px.
//
// Props:
//   view : current SPA view id
//   go   : (id) => void  navigation callback
const ITEMS = [
  { id: 'home', label: 'Home', Icon: Home, color: '#2563EB', tile: '#DBEAFE' },
  { id: 'classes', label: 'Lessons', Icon: BookOpen, color: '#0D9488', tile: '#CCFBF1' },
  { id: 'search', label: 'Search', Icon: Search, color: '#EA580C', tile: '#FFEDD5' },
  { id: 'plans', label: 'Premium', Icon: Crown, color: '#D97706', center: true },
  { id: 'profile', label: 'Profile', Icon: UserIcon, color: '#DB2777', tile: '#FCE7F3' },
]

const isActive = (id, view) =>
  view === id ||
  (id === 'classes' && ['books', 'chapters', 'lessons', 'lesson-view', 'lesson-library'].includes(view)) ||
  (id === 'profile' && ['admin', 'change-password', 'dashboard'].includes(view))

export default function AppBottomNav({ view, go }) {
  // In the Android app the centre item is "My Plan" (status / Google Play plans)
  const [inApp, setInApp] = useState(false)
  useEffect(() => { setInApp(inNativeApp()) }, [])
  // Clean flat bar (white, line icons, soft pill on the active item). Height is
  // --lg-nav-h; floating buttons sit above it using the same variable.
  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50" aria-label="Main">
      <div
        className="max-w-[440px] mx-auto bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-white/10"
        style={{ paddingBottom: 'var(--lg-sab)', boxShadow: '0 -2px 12px rgba(15,23,42,.05)' }}
      >
        <div className="grid grid-cols-5 px-1" style={{ height: 'var(--lg-nav-h)' }}>
          {ITEMS.map((it) => {
            const active = isActive(it.id, view)
            const { Icon } = it
            const label = it.center && inApp ? 'My Plan' : it.label
            const color = active ? it.color : (it.center ? '#D97706' : '#64748B')
            return (
              <button
                key={it.id}
                onClick={() => go(it.id)}
                className="relative flex flex-col items-center justify-center gap-0.5 focus:outline-none active:scale-95 transition-transform"
                aria-label={label}
                aria-current={active ? 'page' : undefined}
              >
                <span
                  className="grid place-items-center h-8 w-14 rounded-full transition-colors"
                  style={{ background: active ? (it.tile || '#FEF3C7') : 'transparent' }}
                >
                  <Icon className="w-[22px] h-[22px]" strokeWidth={active ? 2.4 : 1.9} style={{ color }} />
                </span>
                <span className="text-[11px] leading-none" style={{ color, fontWeight: active ? 700 : 500 }}>{label}</span>
              </button>
            )
          })}
        </div>
      </div>
    </nav>
  )
}
