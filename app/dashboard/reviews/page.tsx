// app/dashboard/reviews/page.tsx
// ✅ ЗАМЕНИ ЦЕЛИКОМ (светлая тема + всё читаемо/видно)
'use client'

import { useEffect, useMemo, useState } from 'react'
import { supabase } from '@/lib/supabaseClient'
import { useRouter } from 'next/navigation'

type TagRow = {
  id: string
  name: string | null
  code: string
  review_url: string | null
  review_provider: string | null
  yandex_org_id: string | null

  place_title: string | null
  place_rating: number | null
  place_reviews_count: number | null
  place_photo_url: string | null

  yandex_sync_status: string | null
  yandex_sync_error: string | null
  yandex_last_sync: string | null
}

function detectProvider(url: string) {
  const u = (url || '').toLowerCase()
  if (u.includes('yandex')) return 'Yandex'
  if (u.includes('2gis')) return '2GIS'
  if (u.includes('google')) return 'Google'
  return 'Отзывы'
}

function extractYandexOrgId(url: string): string | null {
  try {
    const u = new URL(url)
    const m = u.pathname.match(/\/org\/[^/]+\/(\d+)/)
    if (m?.[1]) return m[1]
    const oid = u.searchParams.get('oid')
    if (oid && /^\d+$/.test(oid)) return oid
    return null
  } catch {
    return null
  }
}

function buildYandexReviewLink(orgId: string) {
  return `https://yandex.ru/maps/?oid=${orgId}`
}

function formatRating(r: number | null) {
  if (r === null || !Number.isFinite(r)) return '—'
  return String(Math.round(r * 10) / 10).replace('.', ',')
}

function formatCount(n: number | null) {
  if (n === null || !Number.isFinite(n)) return '—'
  return n.toLocaleString('ru-RU')
}

function cn(...x: Array<string | false | null | undefined>) {
  return x.filter(Boolean).join(' ')
}

export default function ReviewsPage() {
  const router = useRouter()

  const [loading, setLoading] = useState(true)
  const [tags, setTags] = useState<TagRow[]>([])
  const [syncBusy, setSyncBusy] = useState<Record<string, boolean>>({})

  const selectCols = useMemo(
    () =>
      [
        'id',
        'name',
        'code',
        'review_url',
        'review_provider',
        'yandex_org_id',
        'place_title',
        'place_rating',
        'place_reviews_count',
        'place_photo_url',
        'yandex_sync_status',
        'yandex_sync_error',
        'yandex_last_sync',
      ].join(','),
    []
  )

  const loadAll = async () => {
    const { data: userData } = await supabase.auth.getUser()
    if (!userData?.user) {
      router.push('/login')
      return
    }

    const res = await supabase
      .from('nfc_tags')
      .select(selectCols)
      .eq('user_id', userData.user.id)
      .order('created_at', { ascending: false })

    if (res.error) {
      alert(res.error.message)
      return
    }

    setTags((res.data ?? []) as unknown as TagRow[])
  }

  useEffect(() => {
    ;(async () => {
      setLoading(true)
      await loadAll()
      setLoading(false)
    })()
    // eslint-disable-next-line
  }, [])

  const saveTag = async (id: string, patch: Partial<TagRow>) => {
    const { error } = await supabase.from('nfc_tags').update(patch).eq('id', id)
    if (error) throw error
  }

  const runSync = async (tagId: string) => {
    const { data: userData } = await supabase.auth.getUser()
    const userId = userData?.user?.id
    if (!userId) {
      router.push('/login')
      return
    }

    setSyncBusy((p) => ({ ...p, [tagId]: true }))
    try {
      const res = await fetch('/api/yandex/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tagId, userId }),
      })

      const text = await res.text()
      let json: any = null
      try {
        json = JSON.parse(text)
      } catch {
        // noop
      }

      if (!res.ok) {
        const msg = json?.error || text || `HTTP ${res.status}`
        throw new Error(msg)
      }

      if (!json?.ok) {
        throw new Error(json?.error || text || 'sync failed')
      }

      await loadAll()
    } catch (e: any) {
      alert(e?.message || 'Ошибка синхронизации')
      await loadAll()
    } finally {
      setSyncBusy((p) => ({ ...p, [tagId]: false }))
    }
  }

  const onBlurYandexUrl = async (tag: TagRow, raw: string) => {
    const url = raw.trim()
    const provider = url ? detectProvider(url) : null
    const orgId = url ? extractYandexOrgId(url) : null

    try {
      await saveTag(tag.id, {
        review_url: url || null,
        review_provider: provider,
        yandex_org_id: orgId,
      })
    } catch (e: any) {
      alert(e?.message || 'Ошибка сохранения ссылки')
      return
    }

    if (provider === 'Yandex' && orgId) {
      await runSync(tag.id)
    } else {
      await loadAll()
    }
  }

  const statusLabel = (t: TagRow) => {
    if (syncBusy[t.id]) return { text: 'Синхронизация…', cls: 'text-black/60' }
    if (t.yandex_sync_status === 'running') return { text: 'Синхронизация…', cls: 'text-black/60' }
    if (t.yandex_sync_status === 'error') return { text: 'Ошибка', cls: 'text-red-600' }
    if (t.yandex_sync_status === 'ok') return { text: 'Ок', cls: 'text-emerald-600' }
    return { text: '—', cls: 'text-black/45' }
  }

  if (loading) return <div className="p-4 text-black/70">Загрузка...</div>

  return (
    <div className="w-full p-4 text-black">
      <div className="mb-4">
        <h1 className="text-2xl font-bold">Отзывы</h1>
        <div className="mt-1 text-sm text-black/50">
          Карточки меток с ссылкой на отзывы и синхронизацией данных (Яндекс).
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {tags.map((t) => {
          const orgId = t.yandex_org_id || (t.review_url ? extractYandexOrgId(t.review_url) : null)
          const provider = t.review_provider || (t.review_url ? detectProvider(t.review_url) : 'Отзывы')
          const reviewLink = provider === 'Yandex' && orgId ? buildYandexReviewLink(orgId) : t.review_url || null
          const st = statusLabel(t)

          const canSync = provider === 'Yandex' && !!orgId
          const syncing = !!syncBusy[t.id]

          return (
            <div
              key={t.id}
              className="rounded-2xl border border-black/10 bg-white overflow-hidden shadow-[0_10px_30px_rgba(0,0,0,0.06)]"
            >
              {/* cover */}
              <div className="relative h-[120px] bg-[#EEF4FF] border-b border-black/10">
                {t.place_photo_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={t.place_photo_url} alt="photo" className="h-full w-full object-cover" />
                ) : (
                  <div className="h-full w-full flex items-center justify-center text-xs text-black/45">
                    Фото появится после синка
                  </div>
                )}

                <div className="absolute left-3 top-3 text-[11px] px-2 py-1 rounded-full border border-black/10 bg-white/80 backdrop-blur text-black/70">
                  {provider}
                </div>

                <div className="absolute right-3 top-3 text-[11px] px-2 py-1 rounded-full border border-black/10 bg-white/80 backdrop-blur text-black/80">
                  ⭐ {formatRating(t.place_rating)} • {formatCount(t.place_reviews_count)}
                </div>
              </div>

              {/* content */}
              <div className="p-3 space-y-2">
                <div className="text-xs text-black/55 flex items-center justify-between gap-2">
                  <span className={st.cls}>Статус: {st.text}</span>
                  {t.yandex_last_sync ? (
                    <span className="text-black/40">{new Date(t.yandex_last_sync).toLocaleDateString()}</span>
                  ) : null}
                </div>

                <div className="font-semibold text-sm break-words">{t.name || `Метка (${t.code})`}</div>
                <div className="text-xs text-black/60">
                  {t.place_title ? `Точка: ${t.place_title}` : 'Точка не определена'}
                </div>

                {t.yandex_sync_status === 'error' && t.yandex_sync_error ? (
                  <div className="text-xs text-red-600/90 break-words">{t.yandex_sync_error}</div>
                ) : null}

                <div className="flex flex-wrap gap-2 pt-1">
                  <a
                    href={reviewLink || '#'}
                    target="_blank"
                    rel="noreferrer"
                    className={cn(
                      'h-9 px-3 rounded-xl border text-xs font-medium transition',
                      'border-black/10 bg-black/[0.03] text-black/80 hover:bg-black/[0.06]',
                      !reviewLink && 'opacity-50 pointer-events-none'
                    )}
                  >
                    Открыть
                  </a>

                  <button
                    onClick={() => runSync(t.id)}
                    className={cn(
                      'h-9 px-3 rounded-xl text-xs font-semibold transition',
                      canSync
                        ? 'bg-[#2E9BFF] text-white hover:brightness-110'
                        : 'bg-black/[0.03] text-black/40 cursor-not-allowed border border-black/10'
                    )}
                    disabled={syncing || !canSync}
                    title={provider !== 'Yandex' ? 'Нужна ссылка Яндекс.Карт' : !orgId ? 'В ссылке нет oid/orgId' : ''}
                  >
                    {syncing ? 'Синк…' : 'Обновить'}
                  </button>
                </div>

                <div className="pt-2 border-t border-black/10">
                  <div className="text-black/55 text-[11px] mb-1">Ссылка Яндекс</div>
                  <input
                    defaultValue={t.review_url || ''}
                    placeholder="Вставь ссылку на организацию Яндекс.Карт"
                    className="w-full px-3 py-2 rounded-xl bg-white border border-black/10 text-xs text-black outline-none placeholder:text-black/35 focus:ring-2 focus:ring-[#2E9BFF]/20"
                    onBlur={(e) => onBlurYandexUrl(t, e.target.value)}
                  />
                  <div className="text-black/45 text-[11px] mt-1">oid: {orgId || '—'}</div>
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
