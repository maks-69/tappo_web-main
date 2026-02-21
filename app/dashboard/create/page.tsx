'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabaseClient'

function slugify(input: string) {
  return (input || '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-') // пробелы -> дефис
    .replace(/[^a-z0-9\-_]/g, '') // только латиница/цифры/ - _
    .replace(/-+/g, '-')
    .slice(0, 40)
}

export default function CreateTaplinkPage() {
  const router = useRouter()
  const [title, setTitle] = useState('')
  const [slug, setSlug] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)

  // автослаг пока пользователь не начал править вручную
  const [slugTouched, setSlugTouched] = useState(false)

  useEffect(() => {
    if (slugTouched) return
    setSlug(slugify(title))
  }, [title, slugTouched])

  const canCreate = useMemo(() => {
    const t = title.trim()
    const s = slugify(slug)
    return t.length > 0 && s.length >= 2
  }, [title, slug])

  const createPage = async () => {
    if (busy) return
    setMsg(null)

    const t = title.trim()
    const s = slugify(slug)

    if (!t) {
      setMsg('Введите название страницы.')
      return
    }
    if (s.length < 2) {
      setMsg('Короткая ссылка должна быть минимум 2 символа (латиница/цифры).')
      return
    }

    setBusy(true)
    try {
      const { data: userData } = await supabase.auth.getUser()
      const user = userData?.user
      if (!user) {
        router.push('/login')
        return
      }

      // проверим уникальность slug у этого пользователя (чтобы не было дублей)
      const exists = await supabase
        .from('pages1')
        .select('id')
        .eq('user_id', user.id)
        .eq('slug', s)
        .maybeSingle()

      if (exists.error && exists.error.code !== 'PGRST116') {
        // PGRST116 = no rows (для maybeSingle)
        throw exists.error
      }
      if (exists.data?.id) {
        setMsg('Такая короткая ссылка уже занята. Измените slug.')
        setBusy(false)
        return
      }

      const { data, error } = await supabase
        .from('pages1')
        .insert([
          {
            user_id: user.id,
            title: t,
            slug: s,
            blocks: [],
          },
        ])
        .select()
        .single()

      if (error) throw error

      router.push(`/dashboard/editor/${data.id}`)
    } catch (e: any) {
      setMsg(e?.message || 'Ошибка создания')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="min-h-[calc(100vh-2rem)]">
      <div className="mx-auto w-full max-w-3xl">
        {/* Header */}
        <div className="mb-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-sky-100 bg-sky-50 px-3 py-1 text-xs text-sky-700">
            Создание таплинка
          </div>
          <h1 className="mt-3 text-3xl font-bold tracking-tight text-slate-900">Создание Taplink</h1>
          <p className="mt-2 text-sm text-slate-500">
            Название — как будет отображаться в редакторе. Короткая ссылка — адрес страницы вида{' '}
            <span className="font-medium text-slate-700">/p/slug</span>.
          </p>
        </div>

        {/* Card */}
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
          {msg ? (
            <div className="mb-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {msg}
            </div>
          ) : null}

          <div className="grid gap-4">
            <div>
              <div className="mb-1 text-xs font-medium text-slate-600">Название страницы</div>
              <input
                placeholder="Например: Кофейня Tappo"
                className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-slate-900 outline-none shadow-sm focus:ring-2 focus:ring-sky-300"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <div className="text-xs font-medium text-slate-600">Короткая ссылка</div>
                <div className="text-[11px] text-slate-400">только латиница/цифры, “-”, “_”</div>
              </div>

              <input
                placeholder="например: coffeetappo"
                className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-slate-900 outline-none shadow-sm focus:ring-2 focus:ring-sky-300"
                value={slug}
                onChange={(e) => {
                  setSlugTouched(true)
                  setSlug(e.target.value)
                }}
              />

              <div className="mt-2 text-xs text-slate-500">
                Итоговый адрес:{' '}
                <span className="font-semibold text-slate-800">/p/{slugify(slug) || 'slug'}</span>
              </div>
            </div>

            <div className="pt-2">
              <button
                onClick={createPage}
                disabled={!canCreate || busy}
                className={[
                  'w-full sm:w-auto rounded-2xl px-6 py-3 text-sm font-semibold transition focus:outline-none focus:ring-2 focus:ring-sky-300',
                  busy || !canCreate
                    ? 'cursor-not-allowed bg-slate-100 text-slate-400'
                    : 'bg-slate-900 text-white hover:opacity-95',
                ].join(' ')}
              >
                {busy ? 'Создаю…' : 'Создать'}
              </button>

              <button
                type="button"
                onClick={() => router.push('/dashboard/pages')}
                className="ml-0 mt-3 block text-sm text-slate-500 hover:text-slate-900 sm:ml-4 sm:mt-0 sm:inline-block"
              >
                Отмена
              </button>
            </div>
          </div>
        </div>

        {/* Hint */}
        <div className="mt-4 rounded-2xl border border-sky-100 bg-sky-50 px-4 py-3 text-xs text-sky-800">
          После создания откроется редактор. Ссылку можно будет менять в настройках страницы (сделаем позже).
        </div>
      </div>
    </main>
  )
}
