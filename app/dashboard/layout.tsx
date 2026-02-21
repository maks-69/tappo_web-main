'use client'

import React, { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import TopBar from '@/app/dashboard/_components/TopBar'
import { supabase } from '@/lib/supabaseClient'

type NavItem = { href: string; label: string }

function cn(...x: Array<string | false | null | undefined>) {
  return x.filter(Boolean).join(' ')
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()

  const [mobileOpen, setMobileOpen] = useState(false)

  // auth gate
  const [authReady, setAuthReady] = useState(false)
  const [authed, setAuthed] = useState(false)

  useEffect(() => {
    let alive = true

    ;(async () => {
      const { data } = await supabase.auth.getSession()
      if (!alive) return

      const ok = !!data.session
      setAuthed(ok)
      setAuthReady(true)

      if (!ok) {
        const next = encodeURIComponent(pathname || '/dashboard')
        router.replace(`/login?next=${next}`)
      }
    })()

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!alive) return

      const ok = !!session
      setAuthed(ok)

      // если сессия пропала — уводим на логин
      if (!ok) {
        const next = encodeURIComponent(pathname || '/dashboard')
        router.replace(`/login?next=${next}`)
      }
    })

    return () => {
      alive = false
      sub?.subscription?.unsubscribe()
    }
    // pathname важно, чтобы next был актуальным
  }, [router, pathname])

  const nav: NavItem[] = useMemo(
    () => [
      { href: '/dashboard', label: 'Главная' },
      { href: '/dashboard/pages', label: 'Мои таплинки' },
      { href: '/dashboard/nfc', label: 'Мои метки' },
      { href: '/dashboard/reviews', label: 'Отзывы' },
      { href: '/dashboard/analytics', label: 'Аналитика' },
      { href: '/dashboard/billing', label: 'Тариф и оплата' },
      { href: '/dashboard/settings', label: 'Настройки' },
    ],
    []
  )

  const NavLinks = ({ onNavigate }: { onNavigate?: () => void }) => (
    <nav className="space-y-2">
      {nav.map((item) => {
        const active = pathname === item.href
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => onNavigate?.()}
            className={cn(
              'group flex items-center gap-3 px-4 py-3 rounded-xl border transition select-none',
              'focus:outline-none focus:ring-2 focus:ring-sky-300',
              active
                ? 'bg-white/12 border-white/20 text-white'
                : 'bg-white/5 border-white/10 text-white/85 hover:text-white hover:bg-white/10'
            )}
          >
            <span
              className={cn(
                'h-2 w-2 rounded-full transition',
                active ? 'bg-sky-300' : 'bg-white/30 group-hover:bg-white/50'
              )}
            />
            <span className="text-sm font-medium">{item.label}</span>
          </Link>
        )
      })}
    </nav>
  )

  const Brand = ({ onClick }: { onClick?: () => void }) => (
    <Link
      href="/"
      onClick={onClick}
      className="inline-flex flex-col items-start gap-1 focus:outline-none focus:ring-2 focus:ring-sky-300 rounded-xl"
      title="На публичную главную"
    >
      <div className="text-2xl font-bold tracking-tight leading-none">Tappo</div>
      <div className="text-xs text-white/55">Личный кабинет</div>
    </Link>
  )

  // Пока мы не знаем сессию — показываем "скелет", чтобы не мерцало.
  if (!authReady) {
    return (
      <div className="min-h-screen bg-white text-slate-900">
        <div className="mx-auto max-w-6xl px-4 py-10">
          <div className="h-8 w-40 rounded-xl bg-slate-200/70" />
          <div className="mt-6 grid gap-3">
            <div className="h-14 rounded-2xl bg-slate-200/60" />
            <div className="h-14 rounded-2xl bg-slate-200/60" />
            <div className="h-14 rounded-2xl bg-slate-200/60" />
          </div>
          <div className="mt-10 h-40 rounded-3xl bg-slate-200/50" />
        </div>
      </div>
    )
  }

  // Если не авторизован — layout уже отправил на /login, здесь ничего не рисуем
  if (!authed) return null

  return (
    <div className="min-h-screen overflow-x-hidden bg-white text-slate-900">
      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-[60] md:hidden">
          <div
            className="absolute inset-0 bg-slate-900/45 backdrop-blur-[2px]"
            onClick={() => setMobileOpen(false)}
          />

          <aside className="absolute left-0 top-0 h-full w-[86%] max-w-[340px]">
            <div className="h-full border-r border-white/10 bg-gradient-to-b from-[#071E33] via-[#061A2C] to-[#041221] text-white p-6">
              <div className="flex items-center justify-between gap-3">
                <Brand onClick={() => setMobileOpen(false)} />

                <button
                  onClick={() => setMobileOpen(false)}
                  className="h-10 w-10 rounded-xl border border-white/10 bg-white/5 text-white hover:bg-white/10 focus:outline-none focus:ring-2 focus:ring-sky-300"
                  aria-label="close menu"
                >
                  ✕
                </button>
              </div>

              <div className="mt-6">
                <NavLinks onNavigate={() => setMobileOpen(false)} />
              </div>
            </div>
          </aside>
        </div>
      )}

      <div className="flex min-h-screen w-full">
        {/* Desktop sidebar */}
        <aside className="hidden md:flex w-72 shrink-0 flex-col border-r border-white/10 bg-gradient-to-b from-[#071E33] via-[#061A2C] to-[#041221] text-white">
          <div className="p-6">
            <Brand />

            <div className="mt-7">
              <NavLinks />
            </div>
          </div>

          <div className="mt-auto p-6 text-xs text-white/40">© {new Date().getFullYear()} Tappo</div>
        </aside>

        {/* Main */}
        <main className="flex-1 min-w-0 bg-white">
          <div className="sticky top-0 z-40 bg-white">
            <div className="bg-white">
              <TopBar onMenu={() => setMobileOpen(true)} />
            </div>
            <div className="h-px w-full bg-slate-200/70" />
          </div>

          <div className="p-4 md:p-10">
            <div className="mx-auto w-full max-w-6xl">{children}</div>
          </div>
        </main>
      </div>
    </div>
  )
}
