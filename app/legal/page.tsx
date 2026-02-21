'use client'

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useMemo } from 'react'

function safeReturnPath(v: string | null) {
  if (!v) return null
  // защита от внешних редиректов
  if (!v.startsWith('/')) return null
  return v
}

export default function LegalIndexPage() {
  const router = useRouter()
  const sp = useSearchParams()

  const returnTo = useMemo(() => safeReturnPath(sp.get('return')), [sp])

  const withReturn = (href: string) => {
    if (!returnTo) return href
    const sep = href.includes('?') ? '&' : '?'
    return `${href}${sep}return=${encodeURIComponent(returnTo)}`
  }

  const handleBack = () => {
    // Сначала пытаемся вернуться по истории
    router.back()

    // Фоллбек: если история не туда/пустая — вернём в настройки (или return)
    setTimeout(() => {
      router.replace(returnTo || '/dashboard/settings')
    }, 150)
  }

  return (
    <main className="min-h-screen bg-gradient-to-b from-[#F6FAFF] via-white to-[#F1F7FF] text-[#0B1B3A]">
      <div className="mx-auto max-w-3xl px-4 py-12">
        <button
          onClick={handleBack}
          className="text-sm text-slate-600 hover:text-[#0B1B3A]"
        >
          ← Назад
        </button>

        <h1 className="mt-6 text-3xl font-semibold tracking-tight">Документы</h1>
        <p className="mt-2 text-sm text-slate-600">Юридические документы сервиса Tappo.</p>

        <div className="mt-6 grid gap-3">
          <Link
            className="rounded-3xl border border-slate-200/70 bg-white/75 p-5 shadow-sm hover:bg-white"
            href={withReturn('/legal/terms')}
          >
            <div className="text-sm font-semibold">Пользовательское соглашение</div>
            <div className="mt-1 text-xs text-slate-600">Условия использования сервиса.</div>
          </Link>

          <Link
            className="rounded-3xl border border-slate-200/70 bg-white/75 p-5 shadow-sm hover:bg-white"
            href={withReturn('/legal/privacy')}
          >
            <div className="text-sm font-semibold">Политика конфиденциальности</div>
            <div className="mt-1 text-xs text-slate-600">Обработка персональных данных.</div>
          </Link>

          <Link
            className="rounded-3xl border border-slate-200/70 bg-white/75 p-5 shadow-sm hover:bg-white"
            href={withReturn('/legal/offer')}
          >
            <div className="text-sm font-semibold">Публичная оферта</div>
            <div className="mt-1 text-xs text-slate-600">Условия покупки и оказания услуг.</div>
          </Link>

          <Link
            className="rounded-3xl border border-slate-200/70 bg-white/75 p-5 shadow-sm hover:bg-white"
            href={withReturn('/legal/cookies')}
          >
            <div className="text-sm font-semibold">Cookies</div>
            <div className="mt-1 text-xs text-slate-600">Использование cookies и похожих технологий.</div>
          </Link>
        </div>
      </div>
    </main>
  )
}
