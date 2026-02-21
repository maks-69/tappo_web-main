// app/api/yandex/sync/route.ts
import { NextResponse } from 'next/server'
import { supabaseAdmin } from '../../../../lib/supabase/admin'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Json = Record<string, any>

function extractYandexOrgId(url: string): string | null {
  try {
    const u = new URL(url)
    const oid = u.searchParams.get('oid')
    if (oid && /^\d+$/.test(oid)) return oid
    const m = u.pathname.match(/\/org\/[^/]+\/(\d+)/)
    if (m?.[1]) return m[1]
    return null
  } catch {
    return null
  }
}

function normalizeYandexUrl(url: string): string {
  const oid = extractYandexOrgId(url)
  return oid ? `https://yandex.ru/maps/?oid=${oid}` : url
}

function isHttpUrl(x: any): x is string {
  return typeof x === 'string' && /^https?:\/\//i.test(x)
}

function uniqKeepOrder(arr: string[]) {
  const seen = new Set<string>()
  const out: string[] = []
  for (const x of arr) {
    const v = (x || '').trim()
    if (!v) continue
    if (seen.has(v)) continue
    seen.add(v)
    out.push(v)
  }
  return out
}

/**
 * Рекурсивно ищем число в объекте по набору "похожих" ключей.
 * Нам важно быть максимально устойчивыми к изменению формата ответа.
 */
function deepFindNumber(obj: any, keyHints: string[]): number | null {
  const hints = keyHints.map((s) => s.toLowerCase())

  const walk = (x: any): number | null => {
    if (!x) return null

    if (typeof x === 'number' && Number.isFinite(x)) return x

    if (typeof x === 'string') {
      const n = Number(x.replace(',', '.'))
      if (Number.isFinite(n)) return n
      return null
    }

    if (Array.isArray(x)) {
      for (const it of x) {
        const r = walk(it)
        if (r !== null) return r
      }
      return null
    }

    if (typeof x === 'object') {
      for (const [k, v] of Object.entries(x)) {
        const kl = k.toLowerCase()
        if (hints.some((h) => kl.includes(h))) {
          const r = walk(v)
          if (r !== null) return r
        }
      }
      for (const v of Object.values(x)) {
        const r = walk(v)
        if (r !== null) return r
      }
    }

    return null
  }

  return walk(obj)
}

function deepFindFirstImageUrl(obj: any): string | null {
  const walk = (x: any): string | null => {
    if (!x) return null
    if (isHttpUrl(x)) {
      // грубо отсекаем не-картинки, но оставляем CDN
      const s = x.toLowerCase()
      if (s.includes('.jpg') || s.includes('.jpeg') || s.includes('.png') || s.includes('.webp')) return x
      if (s.includes('avatars.mds.yandex.net') || s.includes('yastatic.net')) return x
      // иногда приходит без расширения — всё равно годится как "обложка"
      return x
    }
    if (Array.isArray(x)) {
      for (const it of x) {
        const r = walk(it)
        if (r) return r
      }
      return null
    }
    if (typeof x === 'object') {
      for (const v of Object.values(x)) {
        const r = walk(v)
        if (r) return r
      }
    }
    return null
  }

  return walk(obj)
}

/**
 * Yandex Search API (Organizations)
 * Обычно работает так:
 * https://search-maps.yandex.ru/v1/?text=...&type=biz&lang=ru_RU&results=1&apikey=KEY
 *
 * В некоторых аккаунтах/тарифах работает oid=, поэтому пробуем обе стратегии.
 */
async function fetchOrgFromYandexSearchApi(args: { key: string; oid: string; fallbackText?: string }) {
  const { key, oid, fallbackText } = args

  const tryUrls: string[] = []

  // 1) пробуем oid параметр (если поддерживается в тарифе)
  tryUrls.push(
    `https://search-maps.yandex.ru/v1/?oid=${encodeURIComponent(oid)}&lang=ru_RU&results=1&apikey=${encodeURIComponent(
      key
    )}`
  )

  // 2) классический режим: text + type=biz
  tryUrls.push(
    `https://search-maps.yandex.ru/v1/?text=${encodeURIComponent(oid)}&type=biz&lang=ru_RU&results=1&apikey=${encodeURIComponent(
      key
    )}`
  )

  if (fallbackText && fallbackText.trim()) {
    tryUrls.push(
      `https://search-maps.yandex.ru/v1/?text=${encodeURIComponent(
        fallbackText.trim()
      )}&type=biz&lang=ru_RU&results=1&apikey=${encodeURIComponent(key)}`
    )
  }

  let lastErr: any = null

  for (const u of tryUrls) {
    try {
      const res = await fetch(u, { method: 'GET', cache: 'no-store' })
      const text = await res.text()
      if (!res.ok) {
        lastErr = new Error(`Yandex Search API HTTP ${res.status}: ${text.slice(0, 200)}`)
        continue
      }

      const json = JSON.parse(text) as Json

      // ожидаем GeoJSON: features[0].properties.CompanyMetaData
      const feature = Array.isArray(json?.features) ? json.features[0] : null
      if (!feature) {
        lastErr = new Error('Yandex Search API: features пустой')
        continue
      }

      const props = feature?.properties ?? {}
      const cm = props?.CompanyMetaData ?? props?.companyMetaData ?? props

      const title: string | null =
        (typeof cm?.name === 'string' && cm.name.trim()) ||
        (typeof props?.name === 'string' && props.name.trim()) ||
        null

      // рейтинг/отзывы: формат зависит от ответа, поэтому ищем “похожими” ключами
      const rating = deepFindNumber(cm, ['rating', 'ratingvalue'])
      const reviews = deepFindNumber(cm, ['reviews', 'reviewcount', 'ratingcount', 'reviewscount', 'count'])

      // фото: тоже может быть по-разному
      const photoUrl = deepFindFirstImageUrl(cm) || deepFindFirstImageUrl(props) || deepFindFirstImageUrl(feature)

      // если вообще ничего полезного
      if (!title && rating === null && reviews === null && !photoUrl) {
        lastErr = new Error('Yandex Search API: не нашёл ни title/rating/reviews/photo в ответе')
        continue
      }

      return { title, rating, reviews, photoUrl, raw: json }
    } catch (e: any) {
      lastErr = e
    }
  }

  throw lastErr || new Error('Yandex Search API: неизвестная ошибка')
}

export async function POST(req: Request) {
  const body: any = await req.json().catch(() => ({}))
  const tagId: string | undefined = body?.tagId
  const userId: string | undefined = body?.userId

  if (!tagId || !userId) {
    return NextResponse.json({ ok: false, error: 'tagId/userId required' }, { status: 400 })
  }

  const apiKey = process.env.YANDEX_ORG_SEARCH_API_KEY || ''
  if (!apiKey) {
    return NextResponse.json(
      { ok: false, error: 'Нет YANDEX_ORG_SEARCH_API_KEY. Добавь в .env.local и перезапусти dev.' },
      { status: 500 }
    )
  }

  const { data: tag, error: tagErr } = await supabaseAdmin
    .from('nfc_tags')
    .select('id,user_id,review_url,name,code')
    .eq('id', tagId)
    .single()

  if (tagErr || !tag) {
    return NextResponse.json({ ok: false, error: tagErr?.message || 'tag not found' }, { status: 404 })
  }

  if (tag.user_id !== userId) {
    return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 })
  }

  const reviewUrl = (tag.review_url || '').trim()
  if (!reviewUrl) {
    return NextResponse.json({ ok: false, error: 'review_url is empty' }, { status: 400 })
  }

  const oid = extractYandexOrgId(reviewUrl)
  if (!oid) {
    return NextResponse.json({ ok: false, error: 'В ссылке нет oid/orgId. Нужна ссылка организации Яндекс.Карт.' }, { status: 400 })
  }

  const normalized = normalizeYandexUrl(reviewUrl)

  try {
    await supabaseAdmin
      .from('nfc_tags')
      .update({ yandex_sync_status: 'running', yandex_sync_error: null } as any)
      .eq('id', tagId)

    const fallbackText = (tag.name || '').trim() || (tag.code ? `oid ${oid}` : '')
    const org = await fetchOrgFromYandexSearchApi({ key: apiKey, oid, fallbackText })

    const patch: any = {
      yandex_org_id: oid,
      review_provider: 'Yandex',

      place_title: org.title ?? null,
      place_rating: org.rating ?? null,
      place_reviews_count: org.reviews ?? null,
      place_photo_url: org.photoUrl ?? null,

      yandex_last_sync: new Date().toISOString(),
      yandex_sync_status: 'ok',
      yandex_sync_error: null,
    }

    await supabaseAdmin.from('nfc_tags').update(patch).eq('id', tagId)

    return NextResponse.json({
      ok: true,
      oid,
      normalized,
      title: patch.place_title,
      rating: patch.place_rating,
      reviews: patch.place_reviews_count,
      photoUrl: patch.place_photo_url,
    })
  } catch (e: any) {
    const msg = e?.message || 'sync error'
    await supabaseAdmin
      .from('nfc_tags')
      .update({ yandex_sync_status: 'error', yandex_sync_error: msg } as any)
      .eq('id', tagId)

    return NextResponse.json({ ok: false, error: msg }, { status: 500 })
  }
}
