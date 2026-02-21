'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { useMemo } from 'react'

function safeReturnPath(v: string | null) {
  if (!v) return null
  if (!v.startsWith('/')) return null
  return v
}

export default function OfferPage() {
  const router = useRouter()
  const sp = useSearchParams()

  const returnTo = useMemo(() => safeReturnPath(sp.get('return')), [sp])

  const handleBack = () => {
    router.back()
    setTimeout(() => {
      router.replace(returnTo || '/legal')
    }, 150)
  }

  return (
    <main className="min-h-screen bg-gradient-to-b from-[#F6FAFF] via-white to-[#F1F7FF] text-[#0B1B3A]">
      <div className="mx-auto max-w-3xl px-4 py-12">
        <button onClick={handleBack} className="text-sm text-slate-600 hover:text-[#0B1B3A]">
          ← Назад
        </button>

        <h1 className="mt-6 text-3xl font-semibold tracking-tight">Публичная оферта</h1>

        <div className="mt-6 rounded-3xl border border-slate-200/70 bg-white/75 p-6 shadow-sm">
          <div className="text-sm text-slate-700">
            Здесь будет текст публичной оферты Tappo (условия покупки и оказания услуг). Сейчас это временная заглушка —
            мы добавим финальную юридическую версию позже.
          </div>

          <div className="mt-4 text-xs text-slate-500">Последнее обновление: будет указано после публикации.</div>
        </div>

        <div className="mt-6 text-xs text-slate-500">
          <Link href={returnTo || '/legal'} className="font-semibold text-[#0B1B3A] hover:underline">
            Вернуться к списку документов
          </Link>
        </div>
      </div>
    </main>
  )
}
