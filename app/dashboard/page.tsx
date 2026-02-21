'use client'

import { useEffect, useMemo, useState } from 'react'
import { supabase } from '@/lib/supabaseClient'

function isoStartOfDay(d: Date) {
  const x = new Date(d)
  x.setHours(0, 0, 0, 0)
  return x.toISOString()
}

function isoDaysAgo(n: number) {
  const x = new Date()
  x.setDate(x.getDate() - n)
  x.setHours(0, 0, 0, 0)
  return x.toISOString()
}

type TagRow = { id: string; code: string; name: string | null }
type EventRow = {
  event_type: string
  session_id: string | null
  nfc_tag_id: string | null
  created_at: string
  block_id?: string | null
  block_text?: string | null
}

export default function DashboardHome() {
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState('')

  // фильтр дат
  const [preset, setPreset] = useState<'today' | '7d' | '30d' | 'custom'>('30d')
  const [from, setFrom] = useState<string>(() => isoDaysAgo(30))
  const [to, setTo] = useState<string>(() => new Date().toISOString().slice(0, 10)) // yyyy-mm-dd

  // фильтр по метке
  const [selectedTagId, setSelectedTagId] = useState<string>('all')

  const [tags, setTags] = useState<TagRow[]>([])
  const [events, setEvents] = useState<EventRow[]>([])

  // агрегаты
  const [uniqueTouches, setUniqueTouches] = useState(0)
  const [uniqueReviewClicks, setUniqueReviewClicks] = useState(0)
  const [conversion, setConversion] = useState('0%')

  // таблица по меткам
  const [tagStats, setTagStats] = useState<
    { tagId: string; name: string; touches: number; reviews: number; conv: string }[]
  >([])

  // топ кнопок
  const [topButtons, setTopButtons] = useState<{ name: string; clicks: number }[]>([])

  const fromIso = useMemo(() => {
    if (preset === 'today') return isoStartOfDay(new Date())
    if (preset === '7d') return isoDaysAgo(7)
    if (preset === '30d') return isoDaysAgo(30)
    return from.length === 10 ? new Date(from + 'T00:00:00').toISOString() : from
  }, [preset, from])

  const toIso = useMemo(() => {
    if (to.length === 10) return new Date(to + 'T23:59:59').toISOString()
    return new Date().toISOString()
  }, [to])

  const reload = async () => {
    setLoading(true)
    setErrorMsg('')

    const { data: userData } = await supabase.auth.getUser()
    const user = userData?.user
    if (!user) {
      setErrorMsg('Ты не авторизован')
      setLoading(false)
      return
    }

    // метки
    const { data: tagsData, error: tagsError } = await supabase
      .from('nfc_tags')
      .select('id,code,name')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })

    if (tagsError) {
      setErrorMsg(tagsError.message)
      setLoading(false)
      return
    }

    const t = (tagsData || []) as TagRow[]
    setTags(t)

    if (selectedTagId !== 'all' && !t.find((x) => x.id === selectedTagId)) {
      setSelectedTagId('all')
    }

    // события за период: добавляем button_click
    let q = supabase
      .from('events')
      .select('event_type,session_id,nfc_tag_id,created_at,block_id,block_text')
      .eq('user_id', user.id)
      .in('event_type', ['nfc_touch', 'review_click', 'button_click'])
      .gte('created_at', fromIso)
      .lte('created_at', toIso)

    if (selectedTagId !== 'all') {
      q = q.eq('nfc_tag_id', selectedTagId)
    }

    const { data: eventsData, error: eventsError } = await q
    if (eventsError) {
      setErrorMsg(eventsError.message)
      setLoading(false)
      return
    }

    const e = (eventsData || []) as EventRow[]
    setEvents(e)

    // уникальные касания/отзывы по session_id
    const touchSessions = new Set<string>()
    const reviewSessions = new Set<string>()

    for (const row of e) {
      if (!row.session_id) continue
      if (row.event_type === 'nfc_touch') touchSessions.add(row.session_id)
      if (row.event_type === 'review_click') reviewSessions.add(row.session_id)
    }

    const touches = touchSessions.size
    const reviews = reviewSessions.size

    setUniqueTouches(touches)
    setUniqueReviewClicks(reviews)
    setConversion(`${touches > 0 ? Math.round((reviews / touches) * 100) : 0}%`)

    // эффективность меток (nfc_touch + review_click)
    const tagsForTable = selectedTagId === 'all' ? t : t.filter((x) => x.id === selectedTagId)
    const perTag: Record<string, { touch: Set<string>; review: Set<string> }> = {}
    for (const tag of tagsForTable) perTag[tag.id] = { touch: new Set(), review: new Set() }

    for (const row of e) {
      if (!row.session_id || !row.nfc_tag_id) continue
      if (!perTag[row.nfc_tag_id]) perTag[row.nfc_tag_id] = { touch: new Set(), review: new Set() }
      if (row.event_type === 'nfc_touch') perTag[row.nfc_tag_id].touch.add(row.session_id)
      if (row.event_type === 'review_click') perTag[row.nfc_tag_id].review.add(row.session_id)
    }

    const stats = tagsForTable
      .map((tag) => {
        const touchesT = perTag[tag.id]?.touch.size || 0
        const reviewsT = perTag[tag.id]?.review.size || 0
        const c = touchesT > 0 ? Math.round((reviewsT / touchesT) * 100) : 0
        return {
          tagId: tag.id,
          name: tag.name || `Без названия (${tag.code})`,
          touches: touchesT,
          reviews: reviewsT,
          conv: `${c}%`,
        }
      })
      .sort((a, b) => b.touches - a.touches)

    setTagStats(stats)

    // ТОП кнопок: уникальные клики по кнопкам (по session_id)
    const buttonMap: Record<string, Set<string>> = {}
    for (const row of e) {
      if (row.event_type !== 'button_click') continue
      if (!row.session_id) continue
      const name = (row.block_text || 'Без названия').trim() || 'Без названия'
      if (!buttonMap[name]) buttonMap[name] = new Set<string>()
      buttonMap[name].add(row.session_id)
    }

    const top = Object.entries(buttonMap)
      .map(([name, set]) => ({ name, clicks: set.size }))
      .sort((a, b) => b.clicks - a.clicks)
      .slice(0, 10)

    setTopButtons(top)

    setLoading(false)
  }

  useEffect(() => {
    reload()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fromIso, toIso, selectedTagId])

  // UI helpers (blue/white premium palette)
  const Card = ({ title, value }: { title: string; value: string | number }) => (
    <div className="rounded-3xl border border-black/10 bg-white/70 p-6 shadow-[0_18px_60px_rgba(11,27,58,0.10)] backdrop-blur">
      <div className="text-[#0B1B3A]/60 text-sm mb-2">{title}</div>
      <div className="text-3xl font-extrabold tracking-tight text-[#0B1B3A]">{value}</div>
    </div>
  )

  const chipBase =
    'px-4 py-2 rounded-2xl border text-sm font-semibold transition focus:outline-none focus:ring-2 focus:ring-[#2E9BFF]/30'
  const chipActive =
    'bg-[#2E9BFF] border-[#2E9BFF] text-white shadow-[0_14px_36px_rgba(46,155,255,0.35)] hover:brightness-110'
  const chipIdle = 'bg-white/70 border-black/10 text-[#0B1B3A]/80 hover:bg-white'

  return (
    <div className="max-w-full">
      {/* subtle background accents */}
      <div className="pointer-events-none fixed inset-0 -z-10">
        <div className="absolute -top-40 -left-40 h-[520px] w-[520px] rounded-full bg-[#2E9BFF]/18 blur-[90px]" />
        <div className="absolute top-24 -right-40 h-[520px] w-[520px] rounded-full bg-[#6B86FF]/16 blur-[100px]" />
        <div className="absolute bottom-[-220px] left-1/2 h-[700px] w-[700px] -translate-x-1/2 rounded-full bg-[#00C2FF]/10 blur-[120px]" />
      </div>

      {/* Заголовок */}
      <div className="mb-6">
        <h1 className="text-3xl font-extrabold tracking-tight text-[#0B1B3A]">Главная</h1>
        <div className="mt-1 text-[#0B1B3A]/60 text-sm">
          Аналитика касаний, кликов и конверсии за выбранный период
        </div>
      </div>

      {/* Фильтры */}
      <div className="mb-6 rounded-3xl border border-black/10 bg-white/70 p-4 shadow-[0_18px_60px_rgba(11,27,58,0.10)] backdrop-blur max-w-full">
        <div className="flex flex-col gap-4">
          <div className="flex flex-col md:flex-row md:items-center gap-3 min-w-0">
            <div className="text-[#0B1B3A]/60 text-sm whitespace-nowrap">Фильтр по метке:</div>
            <select
              value={selectedTagId}
              onChange={(e) => setSelectedTagId(e.target.value)}
              className="w-full md:max-w-md min-w-0 rounded-2xl border border-black/10 bg-white/80 px-4 py-3 text-[#0B1B3A] outline-none shadow-sm focus:ring-2 focus:ring-[#2E9BFF]/30"
            >
              <option value="all">Все метки</option>
              {tags.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name || `Без названия (${t.code})`}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap gap-2">
            <button onClick={() => setPreset('today')} className={`${chipBase} ${preset === 'today' ? chipActive : chipIdle}`}>
              Сегодня
            </button>
            <button onClick={() => setPreset('7d')} className={`${chipBase} ${preset === '7d' ? chipActive : chipIdle}`}>
              7 дней
            </button>
            <button onClick={() => setPreset('30d')} className={`${chipBase} ${preset === '30d' ? chipActive : chipIdle}`}>
              30 дней
            </button>
            <button onClick={() => setPreset('custom')} className={`${chipBase} ${preset === 'custom' ? chipActive : chipIdle}`}>
              Свой период
            </button>
          </div>

          {preset === 'custom' && (
            <div className="flex flex-col md:flex-row gap-3 min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <div className="text-[#0B1B3A]/60 text-sm whitespace-nowrap">От:</div>
                <input
                  type="date"
                  value={from.length === 10 ? from : from.slice(0, 10)}
                  onChange={(e) => setFrom(e.target.value)}
                  className="min-w-0 rounded-2xl border border-black/10 bg-white/80 px-4 py-2 text-[#0B1B3A] outline-none shadow-sm focus:ring-2 focus:ring-[#2E9BFF]/30"
                />
              </div>
              <div className="flex items-center gap-2 min-w-0">
                <div className="text-[#0B1B3A]/60 text-sm whitespace-nowrap">До:</div>
                <input
                  type="date"
                  value={to}
                  onChange={(e) => setTo(e.target.value)}
                  className="min-w-0 rounded-2xl border border-black/10 bg-white/80 px-4 py-2 text-[#0B1B3A] outline-none shadow-sm focus:ring-2 focus:ring-[#2E9BFF]/30"
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="mb-6 rounded-3xl border border-red-300/40 bg-red-500/10 p-4 text-red-700">
          {errorMsg}
        </div>
      )}

      {loading ? (
        <div className="text-[#0B1B3A]/70">Загрузка...</div>
      ) : (
        <>
          {/* KPI карточки */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8 max-w-full">
            <Card title="Уникальных касаний" value={uniqueTouches} />
            <Card title="Уникальных переходов к отзывам" value={uniqueReviewClicks} />
            <Card title="Конверсия в отзывы" value={conversion} />
          </div>

          {/* Топ кнопок */}
          <div className="rounded-3xl border border-black/10 bg-white/70 p-6 shadow-[0_18px_60px_rgba(11,27,58,0.10)] backdrop-blur mb-8 max-w-full">
            <div className="flex items-center justify-between gap-3 mb-4">
              <h2 className="text-xl font-bold text-[#0B1B3A]">Топ кликов по кнопкам</h2>
              <div className="text-xs text-[#0B1B3A]/55">Уникальные клики по session_id</div>
            </div>

            {topButtons.length === 0 ? (
              <div className="text-[#0B1B3A]/65">Пока нет кликов по кнопкам за выбранный период</div>
            ) : (
              <div className="overflow-x-auto -mx-2 px-2">
                <table className="min-w-[520px] w-full text-left border-collapse">
                  <thead>
                    <tr className="text-[#0B1B3A]/55 text-sm">
                      <th className="py-2 pr-4 font-semibold">Кнопка</th>
                      <th className="py-2 pr-4 font-semibold">Уникальных кликов</th>
                    </tr>
                  </thead>
                  <tbody>
                    {topButtons.map((r, idx) => (
                      <tr key={r.name + idx} className="border-t border-black/10">
                        <td className="py-3 pr-4 break-words text-[#0B1B3A]">{r.name}</td>
                        <td className="py-3 pr-4 text-[#0B1B3A] font-semibold">{r.clicks}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Эффективность меток */}
          <div className="rounded-3xl border border-black/10 bg-white/70 p-6 shadow-[0_18px_60px_rgba(11,27,58,0.10)] backdrop-blur max-w-full">
            <div className="flex items-center justify-between gap-3 mb-4">
              <h2 className="text-xl font-bold text-[#0B1B3A]">Эффективность меток</h2>
              <div className="text-xs text-[#0B1B3A]/55">Касания → переходы к отзывам</div>
            </div>

            {tagStats.length === 0 ? (
              <div className="text-[#0B1B3A]/65">Нет данных за выбранный период</div>
            ) : (
              <div className="overflow-x-auto -mx-2 px-2">
                <table className="min-w-[620px] w-full text-left border-collapse">
                  <thead>
                    <tr className="text-[#0B1B3A]/55 text-sm">
                      <th className="py-2 pr-4 font-semibold">Метка</th>
                      <th className="py-2 pr-4 font-semibold">Касания</th>
                      <th className="py-2 pr-4 font-semibold">Отзывы</th>
                      <th className="py-2 pr-4 font-semibold">Конверсия</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tagStats.map((r) => (
                      <tr key={r.tagId} className="border-t border-black/10">
                        <td className="py-3 pr-4 break-words text-[#0B1B3A]">{r.name}</td>
                        <td className="py-3 pr-4 text-[#0B1B3A] font-semibold">{r.touches}</td>
                        <td className="py-3 pr-4 text-[#0B1B3A] font-semibold">{r.reviews}</td>
                        <td className="py-3 pr-4">
                          <span className="inline-flex items-center rounded-full bg-[#2E9BFF]/10 px-3 py-1 text-sm font-bold text-[#1D6FFF] border border-[#2E9BFF]/20">
                            {r.conv}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="mt-8 text-[#0B1B3A]/55 max-w-full">
            Дальше: добавим “Тип кнопки” (Отзывы/Запись/Соцсети) в редактор, чтобы аналитика была 100% точной даже с
            короткими ссылками.
          </div>
        </>
      )}
    </div>
  )
}
