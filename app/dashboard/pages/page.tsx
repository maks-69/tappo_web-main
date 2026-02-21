'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabaseClient'

type Align = 'left' | 'center' | 'right'

type PageStyle = {
  titleStyle?: { fontFamily?: string; fontSize?: string; color?: string; align?: Align }
  descriptionStyle?: { fontFamily?: string; fontSize?: string; color?: string; align?: Align }
}

type PageRow = {
  id: string
  title: string | null
  slug: string | null
  avatar_url: string | null
  banner_url: string | null
  description: string | null
  data: PageStyle | null
  created_at: string
}

function makeSlugSuffix(len = 6) {
  const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789'
  let out = ''
  for (let i = 0; i < len; i++) out += alphabet[Math.floor(Math.random() * alphabet.length)]
  return out
}

function baseSlug(s: string) {
  return s.replace(/-[a-z0-9]{6}$/i, '')
}

function ensurePageData(p: PageRow | null): PageRow {
  const page = (p ?? ({} as any)) as PageRow
  const d = (page.data ?? {}) as PageStyle
  const titleStyle = d.titleStyle ?? {}
  const descriptionStyle = d.descriptionStyle ?? {}
  return {
    ...page,
    data: {
      titleStyle: {
        fontFamily: titleStyle.fontFamily ?? 'Inter',
        fontSize: titleStyle.fontSize ?? '18px',
        color: titleStyle.color ?? '#111827',
        align: (titleStyle.align ?? 'center') as Align,
      },
      descriptionStyle: {
        fontFamily: descriptionStyle.fontFamily ?? 'Inter',
        fontSize: descriptionStyle.fontSize ?? '13px',
        color: descriptionStyle.color ?? '#6B7280',
        align: (descriptionStyle.align ?? 'center') as Align,
      },
    },
  }
}

/* ---------- Mini header preview (обрезаем на описании) ---------- */
function TaplinkHeaderMini({ page }: { page: PageRow }) {
  const p = ensurePageData(page)
  const titleStyle = p.data!.titleStyle!
  const descStyle = p.data!.descriptionStyle!

  return (
    <div className="rounded-[24px] overflow-hidden bg-[#F4F7FB] text-[#111827] border border-slate-200 shadow-[0_10px_30px_rgba(2,6,23,0.08)]">
      {/* мини-баннер */}
      <div className="h-[110px] w-full overflow-hidden bg-[#EAF1FF]">
        {p.banner_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.banner_url} alt="" className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full items-center justify-center text-[11px] text-[#94A3B8]">Баннер</div>
        )}
      </div>

      {/* мини-аватар + заголовок + описание */}
      <div className="-mt-8 flex flex-col items-center px-4 pb-4">
        <div className="h-[70px] w-[70px] overflow-hidden rounded-full border-[3px] border-[#F4F7FB] bg-white shadow-[0_10px_26px_rgba(2,6,23,0.14)]">
          {p.avatar_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={p.avatar_url} alt="" className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full items-center justify-center text-[10px] text-[#94A3B8]">Аватар</div>
          )}
        </div>

        <div className="mt-2 w-full">
          <div
            className="font-extrabold tracking-tight"
            style={{
              fontFamily: titleStyle.fontFamily,
              fontSize: titleStyle.fontSize,
              color: titleStyle.color,
              textAlign: titleStyle.align,
              lineHeight: '22px',
            }}
          >
            {p.title || 'Без названия'}
          </div>

          {!!p.description && (
            <div
              className="mt-1"
              style={{
                fontFamily: descStyle.fontFamily,
                fontSize: descStyle.fontSize,
                color: descStyle.color,
                textAlign: descStyle.align,
                whiteSpace: 'pre-wrap',
                lineHeight: '18px',
              }}
            >
              <div className="line-clamp-2">{p.description}</div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default function PagesPage() {
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [pages, setPages] = useState<PageRow[]>([])
  const [origin, setOrigin] = useState('')

  useEffect(() => {
    setOrigin(window.location.origin)
  }, [])

  const load = async () => {
    setLoading(true)
    const { data: userData } = await supabase.auth.getUser()
    if (!userData?.user) {
      router.push('/login')
      return
    }

    const { data, error } = await supabase
      .from('pages1')
      .select('id,title,slug,avatar_url,banner_url,description,data,created_at')
      .eq('user_id', userData.user.id)
      .order('created_at', { ascending: false })

    if (error) alert(error.message)
    setPages((data || []) as PageRow[])
    setLoading(false)
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      alert('Скопировано')
    } catch {
      alert('Не удалось скопировать')
    }
  }

  const duplicate = async (p: PageRow) => {
    const { data: userData } = await supabase.auth.getUser()
    const user = userData?.user
    if (!user) {
      router.push('/login')
      return
    }

    const base = baseSlug((p.slug || 'page').toLowerCase())
    const newSlug = `${base}-${makeSlugSuffix(6)}`

    const { data, error } = await supabase
      .from('pages1')
      .insert([
        {
          user_id: user.id,
          title: `${p.title || 'Таплинк'} (копия)`,
          slug: newSlug,
          avatar_url: p.avatar_url ?? null,
          banner_url: p.banner_url ?? null,
          description: p.description ?? null,
          data: p.data ?? null,
        },
      ])
      .select('id')
      .single()

    if (error || !data?.id) {
      alert(error?.message || 'Не удалось создать копию')
      return
    }

    alert('Создана копия. Открою редактор.')
    router.push(`/dashboard/editor/${data.id}`)
  }

  const deletePage = async (id: string) => {
    if (!confirm('Удалить таплинк?')) return

    await supabase.from('taplink_blocks').delete().eq('page_id', id)

    const { error } = await supabase.from('pages1').delete().eq('id', id)
    if (error) {
      alert(error.message)
      return
    }
    await load()
  }

  if (loading) return <div className="text-slate-600">Загрузка...</div>

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Мои таплинки</h1>
          <div className="mt-1 text-sm text-slate-500">Создавай, редактируй и делись ссылками на страницы</div>
        </div>

        <button
          onClick={() => router.push('/dashboard/create')}
          className="px-4 py-2 rounded-xl bg-sky-600 text-white font-semibold shadow-sm hover:bg-sky-700 transition focus:outline-none focus:ring-2 focus:ring-sky-300"
        >
          + Создать таплинк
        </button>
      </div>

      {pages.length === 0 ? (
        <div className="text-slate-600">Пока нет taplink страниц</div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4 max-w-6xl">
          {pages.map((p) => {
            const publicUrl = p.slug ? `${origin}/p/${p.slug}` : ''

            return (
              <div
                key={p.id}
                className="rounded-[26px] overflow-hidden border border-slate-200 bg-white shadow-sm"
              >
                {/* превью */}
                <div className="p-4">
                  <div className="mx-auto w-full max-w-[300px]">
                    <TaplinkHeaderMini page={p} />
                  </div>
                </div>

                {/* низ — панель с кнопками (ГРАДИЕНТ как левое меню) */}
                <div className="px-4 py-4 text-white bg-gradient-to-b from-[#071E33] via-[#061A2C] to-[#041221]">
                  <div className="w-full rounded-2xl bg-white/8 border border-white/10 px-3 py-2 shadow-[0_14px_40px_rgba(0,0,0,0.35)]">
  <div className="text-white font-semibold leading-tight text-[13px]">
    {p.title || 'Таплинк'}
  </div>
  <div className="text-sky-200 text-[12px]">
    Публичная: {p.slug ? `/p/${p.slug}` : 'slug не задан'}
  </div>
</div>


                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <button
                      onClick={() => router.push(`/dashboard/editor/${p.id}`)}
                      className="h-10 rounded-2xl bg-white/10 text-white font-semibold border border-white/10 hover:bg-white/15 transition text-[13px] focus:outline-none focus:ring-2 focus:ring-sky-300"
                    >
                      Редактировать
                    </button>

                    <button
                      disabled={!publicUrl}
                      onClick={() => publicUrl && copy(publicUrl)}
                      className="h-10 rounded-2xl bg-white/10 text-white font-semibold border border-white/10 hover:bg-white/15 transition disabled:opacity-40 text-[13px] focus:outline-none focus:ring-2 focus:ring-sky-300"
                    >
                      Скопировать
                    </button>

                    <button
                      onClick={() => duplicate(p)}
                      className="h-10 rounded-2xl bg-white/10 text-white font-semibold border border-white/10 hover:bg-white/15 transition text-[13px] focus:outline-none focus:ring-2 focus:ring-sky-300"
                    >
                      Копия
                    </button>

                    <button
                      onClick={() => deletePage(p.id)}
                      className="h-10 rounded-2xl bg-white/10 text-white font-semibold border border-white/10 hover:bg-white/15 transition text-[13px] focus:outline-none focus:ring-2 focus:ring-sky-300"
                    >
                      Удалить
                    </button>
                  </div>

                  {publicUrl ? (
                    <div className="mt-2 text-[11px] text-white/60 break-all">{publicUrl}</div>
                  ) : null}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
