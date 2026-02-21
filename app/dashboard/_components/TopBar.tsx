'use client'

import { usePathname, useRouter } from 'next/navigation'

export default function TopBar({ onMenu }: { onMenu?: () => void }) {
  const router = useRouter()
  const pathname = usePathname()

  const showBack = pathname !== '/dashboard'

  const smartBack = () => {
    if (typeof window !== 'undefined' && window.history.length > 1) {
      router.back()
      return
    }
    router.push('/dashboard')
  }

  return (
    <div className="sticky top-0 z-40 bg-white/90 backdrop-blur overflow-x-hidden">
      <div className="mx-auto max-w-6xl px-4 py-3 md:px-10 w-full">
        <div className="flex items-center justify-between gap-3 min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onMenu}
              className="md:hidden h-10 w-10 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-300"
              aria-label="open menu"
              title="Меню"
            >
              ☰
            </button>

            <div className="md:hidden text-base font-semibold truncate text-slate-900">Tappo</div>
          </div>

          {showBack ? (
            <button
              onClick={smartBack}
              className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-900 whitespace-nowrap focus:outline-none focus:ring-2 focus:ring-sky-300"
            >
              ← Назад
            </button>
          ) : (
            <div className="h-10" />
          )}
        </div>
      </div>

      <div className="h-px w-full bg-slate-200/70" />
    </div>
  )
}
