// app/dashboard/nfc/page.tsx
// ✅ ЗАМЕНИ ЦЕЛИКОМ
// - Светлая тема (без чёрных инпутов)
// - Все кнопки всегда видны (flex-wrap + правильные ряды)
// - Компактные строки (меньше паддинги/высоты)
// - Поиск по названию/коду метки
// - Создать 1 метку + массовое 1/5/10/50

'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabaseClient'

type PageRow = { id: string; title: string | null; slug: string | null }

type TagRow = {
  id: string
  code: string
  name: string | null
  page_id: string | null
  is_locked: boolean
  delete_pin: string | null
  created_at: string
}

function cn(...x: Array<string | false | null | undefined>) {
  return x.filter(Boolean).join(' ')
}

function makeCode(len = 8) {
  const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789'
  let out = ''
  for (let i = 0; i < len; i++) out += alphabet[Math.floor(Math.random() * alphabet.length)]
  return out
}

function makePin6() {
  return String(Math.floor(Math.random() * 1_000_000)).padStart(6, '0')
}

function naturalCompare(a: string, b: string) {
  return a.localeCompare(b, 'ru', { numeric: true, sensitivity: 'base' })
}

function normalize(s: string) {
  return (s || '').toLowerCase().trim()
}

export default function NFCPage() {
  const router = useRouter()

  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState('')

  const [pages, setPages] = useState<PageRow[]>([])
  const [tags, setTags] = useState<TagRow[]>([])

  const [bulkCount, setBulkCount] = useState<1 | 5 | 10 | 50>(5)
  const [bulkPrefix, setBulkPrefix] = useState('Метка')

  const [q, setQ] = useState('')
  const [nameDraft, setNameDraft] = useState<Record<string, string>>({})

  const [origin, setOrigin] = useState('') // чтобы не дергать window в рендере

  useEffect(() => {
    if (typeof window !== 'undefined') setOrigin(window.location.origin)
  }, [])

  const pagesMap = useMemo(() => {
    const m: Record<string, PageRow> = {}
    for (const p of pages) m[p.id] = p
    return m
  }, [pages])

  const filteredTags = useMemo(() => {
    const qq = normalize(q)
    if (!qq) return tags
    return tags.filter((t) => {
      const a = normalize(t.name || '')
      const b = normalize(t.code || '')
      return a.includes(qq) || b.includes(qq)
    })
  }, [tags, q])

  const loadAll = async () => {
    setLoading(true)
    setErrorMsg('')

    const { data: userData } = await supabase.auth.getUser()
    if (!userData?.user) {
      router.push('/login')
      return
    }

    const pagesRes = await supabase
      .from('pages1')
      .select('id,title,slug')
      .eq('user_id', userData.user.id)
      .order('created_at', { ascending: false })

    if (pagesRes.error) {
      setErrorMsg(pagesRes.error.message)
      setLoading(false)
      return
    }

    const tagsRes = await supabase
      .from('nfc_tags')
      .select('id,code,name,page_id,is_locked,delete_pin,created_at')
      .eq('user_id', userData.user.id)
      .order('created_at', { ascending: false })

    if (tagsRes.error) {
      setErrorMsg(tagsRes.error.message)
      setLoading(false)
      return
    }

    const t = (tagsRes.data || []) as TagRow[]

    t.sort((x, y) => {
      if (x.created_at !== y.created_at) return y.created_at.localeCompare(x.created_at)
      const ax = (x.name || x.code).trim()
      const ay = (y.name || y.code).trim()
      return naturalCompare(ax, ay)
    })

    setPages((pagesRes.data || []) as PageRow[])
    setTags(t)

    setNameDraft((prev) => {
      const next = { ...prev }
      for (const row of t) if (next[row.id] === undefined) next[row.id] = row.name || ''
      for (const k of Object.keys(next)) if (!t.find((x) => x.id === k)) delete next[k]
      return next
    })

    setLoading(false)
  }

  useEffect(() => {
    loadAll()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      // минимально, без тостов
      alert('Скопировано')
    } catch {
      alert('Не удалось скопировать')
    }
  }

  const bindPage = async (tagId: string, pageId: string | null) => {
    const tag = tags.find((t) => t.id === tagId)
    if (!tag) return

    if (tag.is_locked) {
      alert('Метка защищена. Сними защиту, чтобы менять привязку.')
      return
    }

    const { error } = await supabase.from('nfc_tags').update({ page_id: pageId }).eq('id', tagId)
    if (error) alert(error.message)
    await loadAll()
  }

  const lockTag = async (tagId: string) => {
    const { error } = await supabase.from('nfc_tags').update({ is_locked: true }).eq('id', tagId)
    if (error) alert(error.message)
    await loadAll()
  }

  const unlockTag = async (tagId: string) => {
    const { error } = await supabase.from('nfc_tags').update({ is_locked: false }).eq('id', tagId)
    if (error) alert(error.message)
    await loadAll()
  }

  const saveName = async (tagId: string) => {
    const value = (nameDraft[tagId] || '').trim()
    const { error } = await supabase.from('nfc_tags').update({ name: value }).eq('id', tagId)
    if (error) {
      alert(error.message)
      return
    }
    await loadAll()
  }

  const deleteTag = async (tagId: string) => {
    const tag = tags.find((t) => t.id === tagId)
    if (!tag) return

    const pin = tag.delete_pin || ''
    const answer = prompt(`Удаление метки.\nВведи PIN (6 цифр):`)
    if (!answer || answer.trim() !== pin) {
      alert('Неверный PIN. Удаление отменено.')
      return
    }

    const { error } = await supabase.from('nfc_tags').delete().eq('id', tagId)
    if (error) alert(error.message)
    await loadAll()
  }

  const bulkCreate = async (count: number) => {
    const { data: userData } = await supabase.auth.getUser()
    const user = userData?.user
    if (!user) {
      router.push('/login')
      return
    }

    const rows: any[] = []
    for (let i = 1; i <= count; i++) {
      rows.push({
        user_id: user.id,
        code: makeCode(8),
        name: `${bulkPrefix} ${i}`,
        page_id: null,
        is_locked: false,
        delete_pin: makePin6(),
      })
    }

    const { error } = await supabase.from('nfc_tags').insert(rows)
    if (error) {
      alert(error.message)
      return
    }

    alert(`Создано меток: ${count}`)
    await loadAll()
  }

  const createOne = async () => {
    const { data: userData } = await supabase.auth.getUser()
    const user = userData?.user
    if (!user) {
      router.push('/login')
      return
    }

    const row = {
      user_id: user.id,
      code: makeCode(8),
      name: `${bulkPrefix} 1`,
      page_id: null,
      is_locked: false,
      delete_pin: makePin6(),
    }

    const { error } = await supabase.from('nfc_tags').insert([row])
    if (error) {
      alert(error.message)
      return
    }

    alert('Создана 1 метка')
    await loadAll()
  }

  if (loading) return <div className="text-black/70">Загрузка...</div>

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-bold leading-tight text-black">Мои метки</h1>
          <div className="text-black/50 text-sm mt-1">
            Всего: <span className="text-black/80">{tags.length}</span>
            {q.trim() ? (
              <>
                {' '}
                • найдено: <span className="text-black/80">{filteredTags.length}</span>
              </>
            ) : null}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2 w-full md:w-auto">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Поиск по названию или коду…"
            className="w-full sm:w-[340px] h-11 px-4 rounded-xl bg-white border border-black/10 text-black outline-none placeholder:text-black/40 focus:ring-2 focus:ring-[#2E9BFF]/20"
          />
          <button
            onClick={createOne}
            className="h-11 px-4 rounded-xl bg-[#2E9BFF] text-white font-semibold hover:brightness-110"
          >
            + Создать 1 метку
          </button>
        </div>
      </div>

      {errorMsg ? (
        <div className="p-4 rounded-2xl border border-red-200 bg-red-50 text-red-700">{errorMsg}</div>
      ) : null}

      {/* Bulk create (compact, light) */}
      <div className="p-4 rounded-2xl border border-black/10 bg-white shadow-[0_10px_30px_rgba(0,0,0,0.06)] space-y-3">
        <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
          <div className="text-base font-semibold text-black">Массовое создание</div>
          <div className="text-black/45 text-xs">Подсказка: для одной метки — кнопка справа сверху</div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          <div>
            <div className="text-black/55 text-xs mb-1">Количество</div>
            <select
              value={bulkCount}
              onChange={(e) => setBulkCount(Number(e.target.value) as any)}
              className="w-full h-11 px-3 rounded-xl bg-white border border-black/10 text-black outline-none"
            >
              <option value={1}>1</option>
              <option value={5}>5</option>
              <option value={10}>10</option>
              <option value={50}>50</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <div className="text-black/55 text-xs mb-1">Префикс названия</div>
            <input
              value={bulkPrefix}
              onChange={(e) => setBulkPrefix(e.target.value)}
              placeholder="Метка"
              className="w-full h-11 px-3 rounded-xl bg-white border border-black/10 text-black outline-none placeholder:text-black/40"
            />
          </div>
        </div>

        <button
          onClick={() => bulkCreate(bulkCount)}
          className="h-11 px-4 rounded-xl bg-black text-white font-semibold hover:opacity-90"
        >
          Создать {bulkCount} {bulkCount === 1 ? 'метку' : 'меток'}
        </button>
      </div>

      {/* List */}
      <div className="space-y-3">
        {filteredTags.length === 0 ? (
          <div className="text-black/55">{q.trim() ? 'Ничего не найдено' : 'Метки не найдены'}</div>
        ) : (
          filteredTags.map((t) => {
            const nfcLink = origin ? `${origin}/n/${t.code}` : `/n/${t.code}`
            const page = t.page_id ? pagesMap[t.page_id] : null

            return (
              <div
                key={t.id}
                className="p-4 rounded-2xl border border-black/10 bg-white shadow-[0_10px_30px_rgba(0,0,0,0.06)]"
              >
                {/* TOP: title + actions (wrap so buttons never disappear) */}
                <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="font-semibold text-black truncate">
                        {t.name?.trim() ? t.name : `Без названия (${t.code})`}
                      </div>

                      {t.is_locked ? (
                        <span className="text-[11px] px-2 py-0.5 rounded-full border border-black/10 bg-black/[0.03] text-black/70">
                          🔒 защита
                        </span>
                      ) : (
                        <span className="text-[11px] px-2 py-0.5 rounded-full border border-black/10 bg-black/[0.03] text-black/60">
                          открыто
                        </span>
                      )}
                    </div>

                    <div className="text-black/50 text-xs mt-1">
                      Код: <span className="text-black/80">{t.code}</span>
                      <span className="mx-2 text-black/20">•</span>
                      Привязка: <span className="text-black/80">{page?.title || '—'}</span>
                      {page?.slug ? <span className="text-black/50"> ( /p/{page.slug} )</span> : null}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 md:justify-end">
                    <button
                      onClick={() => copy(nfcLink)}
                      className="h-10 px-3 rounded-xl border border-black/10 bg-black/[0.03] text-black/80 hover:bg-black/[0.06] text-sm"
                    >
                      Ссылка NFC
                    </button>

                    {!t.is_locked ? (
                      <button
                        onClick={() => lockTag(t.id)}
                        className="h-10 px-3 rounded-xl border border-black/10 bg-black/[0.03] text-black/80 hover:bg-black/[0.06] text-sm"
                      >
                        Закрыть
                      </button>
                    ) : (
                      <button
                        onClick={() => unlockTag(t.id)}
                        className="h-10 px-3 rounded-xl border border-black/10 bg-black/[0.03] text-black/80 hover:bg-black/[0.06] text-sm"
                      >
                        Снять
                      </button>
                    )}

                    <button
                      onClick={() => deleteTag(t.id)}
                      className="h-10 px-3 rounded-xl border border-red-200 bg-red-50 text-red-600 hover:bg-red-100 text-sm"
                    >
                      Удалить (PIN)
                    </button>
                  </div>
                </div>

                {/* CONTROLS: compact grid */}
                <div className="mt-4 grid grid-cols-1 md:grid-cols-12 gap-3">
                  {/* name */}
                  <div className="md:col-span-5">
                    <div className="text-black/55 text-xs mb-1">Название</div>
                    <div className="flex gap-2">
                      <input
                        value={nameDraft[t.id] ?? ''}
                        onChange={(e) => setNameDraft((p) => ({ ...p, [t.id]: e.target.value }))}
                        className="w-full h-11 px-3 rounded-xl bg-white border border-black/10 text-black outline-none placeholder:text-black/40 focus:ring-2 focus:ring-[#2E9BFF]/20"
                        placeholder="Название метки"
                      />
                      <button
                        onClick={() => saveName(t.id)}
                        className="shrink-0 h-11 px-3 rounded-xl bg-[#2E9BFF] text-white font-semibold hover:brightness-110 text-sm"
                      >
                        Сохранить
                      </button>
                    </div>
                  </div>

                  {/* bind */}
                  <div className="md:col-span-7">
                    <div className="text-black/55 text-xs mb-1">Привязка к таплинку</div>
                    <select
                      value={t.page_id || ''}
                      onChange={(e) => bindPage(t.id, e.target.value || null)}
                      disabled={t.is_locked}
                      className={cn(
                        'w-full h-11 px-3 rounded-xl bg-white border border-black/10 text-black outline-none',
                        t.is_locked && 'opacity-60 cursor-not-allowed'
                      )}
                    >
                      <option value="">Не привязано</option>
                      {pages.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.title || 'Без названия'} {p.slug ? `(/p/${p.slug})` : ''}
                        </option>
                      ))}
                    </select>
                    <div className="text-black/45 text-[11px] mt-1">
                      {t.is_locked ? 'Чтобы сменить привязку — снимите защиту.' : 'Можно менять привязку сразу.'}
                    </div>
                  </div>
                </div>
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
