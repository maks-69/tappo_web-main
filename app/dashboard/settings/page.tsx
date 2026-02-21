'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabaseClient'

type SubStatus = 'free' | 'trial' | 'active' | 'past_due' | 'canceled' | 'unknown'

function isAbortError(e: any) {
  const name = e?.name || e?.cause?.name
  return name === 'AbortError'
}

function badgeForStatus(s: SubStatus) {
  if (s === 'active') return { label: 'Активна', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' }
  if (s === 'trial') return { label: 'Пробный период', cls: 'bg-sky-50 text-sky-700 border-sky-200' }
  if (s === 'past_due') return { label: 'Проблема с оплатой', cls: 'bg-amber-50 text-amber-800 border-amber-200' }
  if (s === 'canceled') return { label: 'Отменена', cls: 'bg-slate-50 text-slate-700 border-slate-200' }
  if (s === 'free') return { label: 'Бесплатно', cls: 'bg-slate-50 text-slate-700 border-slate-200' }
  return { label: 'Неизвестно', cls: 'bg-slate-50 text-slate-700 border-slate-200' }
}

export default function SettingsPage() {
  const router = useRouter()

  const [busy, setBusy] = useState(false)

  // profile
  const [loading, setLoading] = useState(true)
  const [email, setEmail] = useState<string>('')
  const [name, setName] = useState<string>('')

  const [saveBusy, setSaveBusy] = useState(false)
  const [resetBusy, setResetBusy] = useState(false)

  const [ok, setOk] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)

  // subscription (read-only)
  const [subStatus, setSubStatus] = useState<SubStatus>('unknown')
  const badge = useMemo(() => badgeForStatus(subStatus), [subStatus])

  useEffect(() => {
    let alive = true

    ;(async () => {
      try {
        if (!alive) return
        setLoading(true)
        setErr(null)
        setOk(null)

        const { data, error } = await supabase.auth.getUser()
        if (!alive) return
        if (error) throw error

        const u = data.user
        setEmail(u?.email ?? '')

        const metaName =
          (u?.user_metadata && (u.user_metadata.name as string | undefined)) ||
          (u?.user_metadata && (u.user_metadata.full_name as string | undefined)) ||
          ''
        setName(metaName)

        // Пока биллинг не подключён — считаем free, если пользователь есть
        setSubStatus(u ? 'free' : 'unknown')
      } catch (e: any) {
        if (isAbortError(e)) return
        console.error(e)
        if (!alive) return
        setErr(e?.message || 'Не удалось загрузить профиль.')
      } finally {
        if (!alive) return
        setLoading(false)
      }
    })()

    return () => {
      alive = false
    }
  }, [])

  const canSave = useMemo(() => {
    if (loading) return false
    if (!name.trim()) return false
    return true
  }, [loading, name])

  const handleSaveName = async () => {
    setErr(null)
    setOk(null)

    if (!canSave) {
      setErr('Введите имя.')
      return
    }

    setSaveBusy(true)
    try {
      const { error } = await supabase.auth.updateUser({
        data: { name: name.trim() },
      })
      if (error) throw error
      setOk('Имя сохранено.')
    } catch (e: any) {
      if (isAbortError(e)) return
      setErr(e?.message || 'Не удалось сохранить имя.')
    } finally {
      setSaveBusy(false)
    }
  }

  const handleResetPassword = async () => {
    setErr(null)
    setOk(null)

    if (!email) {
      setErr('Не найден email аккаунта.')
      return
    }

    setResetBusy(true)
    try {
      const redirectTo =
        typeof window !== 'undefined' ? `${window.location.origin}/login?reset=1` : undefined

      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo })
      if (error) throw error
      setOk('Мы отправили письмо для смены пароля. Проверьте почту.')
    } catch (e: any) {
      if (isAbortError(e)) return
      setErr(e?.message || 'Не удалось отправить письмо.')
    } finally {
      setResetBusy(false)
    }
  }

  const handleSignOut = async () => {
    if (busy) return
    setBusy(true)
    try {
      await supabase.auth.signOut()
    } finally {
      router.replace('/login?next=/dashboard')
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Настройки</h1>
        <div className="mt-1 text-sm text-slate-600">Аккаунт, безопасность и статус подписки.</div>
      </div>

      {/* Account */}
      <div className="rounded-3xl border border-slate-200 bg-white p-6">
        <div className="text-sm font-semibold text-slate-900">Аккаунт</div>
        <div className="mt-1 text-sm text-slate-600">Данные профиля и управление безопасностью.</div>

        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="text-xs font-semibold text-slate-700">Email</div>
            <div className="mt-1 text-sm text-slate-900">
              {loading ? <span className="text-slate-400">Загрузка…</span> : email || '—'}
            </div>
            <div className="mt-2 text-xs text-slate-500">Email используется для входа и восстановления пароля.</div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="text-xs font-semibold text-slate-700">Имя</div>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Например: Максим"
              className="mt-2 w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none focus:border-[#2E9BFF]/60"
              disabled={loading}
            />

            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <button
                onClick={handleSaveName}
                disabled={loading || saveBusy || !canSave}
                className={[
                  'rounded-2xl px-4 py-3 text-sm font-semibold text-white',
                  loading || saveBusy || !canSave ? 'bg-slate-300' : 'bg-[#2E9BFF] hover:opacity-95',
                ].join(' ')}
              >
                {saveBusy ? 'Сохраняем…' : 'Сохранить'}
              </button>

              <button
                onClick={handleResetPassword}
                disabled={loading || resetBusy || !email}
                className={[
                  'rounded-2xl px-4 py-3 text-sm font-semibold',
                  loading || resetBusy || !email
                    ? 'border border-slate-200 bg-white text-slate-400'
                    : 'border border-slate-200 bg-white text-slate-900 hover:bg-slate-50',
                ].join(' ')}
              >
                {resetBusy ? 'Отправляем…' : 'Сменить пароль'}
              </button>
            </div>

            <div className="mt-2 text-xs text-slate-500">«Сменить пароль» отправит письмо на ваш email.</div>
          </div>
        </div>

        {err ? (
          <div className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{err}</div>
        ) : null}
        {ok ? (
          <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">
            {ok}
          </div>
        ) : null}

        <div className="mt-6 h-px w-full bg-slate-200/70" />

        <div className="mt-5 flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <div className="text-sm font-semibold text-slate-900">Выйти из профиля</div>
            <div className="mt-1 text-sm text-slate-600">Завершить сессию на этом устройстве.</div>
          </div>

          <button
            onClick={handleSignOut}
            disabled={busy}
            className={[
              'rounded-2xl px-4 py-3 text-sm font-semibold transition',
              'border border-rose-200',
              busy ? 'bg-rose-100 text-rose-400' : 'bg-rose-50 text-rose-700 hover:bg-rose-100',
            ].join(' ')}
          >
            {busy ? 'Выходим…' : 'Выйти из профиля'}
          </button>
        </div>
      </div>

      {/* Subscription status */}
      <div className="rounded-3xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="text-sm font-semibold text-slate-900">Подписка</div>
            <div className="mt-1 text-sm text-slate-600">
              Здесь отображается статус. Управление тарифом — во вкладке «Тариф и оплата».
            </div>
          </div>

          <span
            className={[
              'inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold',
              badge.cls,
            ].join(' ')}
          >
            <span className="h-2 w-2 rounded-full bg-current opacity-60" />
            {badge.label}
          </span>
        </div>

        <div className="mt-4">
          <Link
            href="/dashboard/billing"
            className="inline-flex items-center justify-center rounded-2xl bg-[#2E9BFF] px-5 py-3 text-sm font-semibold text-white hover:opacity-95"
          >
            Перейти к тарифам и оплате
          </Link>
        </div>
      </div>

      {/* Documents */}
      <div className="rounded-3xl border border-slate-200 bg-white p-6">
        <div className="text-sm font-semibold text-slate-900">Документы</div>
        <div className="mt-1 text-sm text-slate-600">Юридическая информация и правила сервиса.</div>

        <div className="mt-4">
          <Link
            href="/legal"
            className="inline-flex items-center justify-center rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-900 hover:bg-slate-50"
          >
            Открыть все документы
          </Link>
        </div>
      </div>

      <div className="text-xs text-slate-500">После выхода потребуется повторный вход для доступа к личному кабинету.</div>
    </div>
  )
}
