'use client'

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'
import { supabase } from '@/lib/supabaseClient'

export default function LoginPage() {
  const router = useRouter()
  const sp = useSearchParams()
  const nextUrl = sp.get('next') || '/dashboard'

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)

  // ✅ Если пользователь уже залогинен — сразу уводим на nextUrl (дашборд/создание)
  useEffect(() => {
    let alive = true

    ;(async () => {
      const { data } = await supabase.auth.getSession()
      if (!alive) return
      if (data.session) router.replace(nextUrl)
    })()

    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      if (!alive) return
      if (session) router.replace(nextUrl)
    })

    return () => {
      alive = false
      sub?.subscription?.unsubscribe()
    }
  }, [router, nextUrl])

  const canSubmit = useMemo(() => {
    if (!email.trim()) return false
    if (!password.trim()) return false
    return true
  }, [email, password])

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setErr(null)
    setMsg(null)

    if (!canSubmit) {
      setErr('Введи email и пароль.')
      return
    }

    setBusy(true)
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password: password.trim(),
      })
      if (error) throw error

      router.replace(nextUrl)
    } catch (e: any) {
      setErr(e?.message || 'Ошибка входа')
    } finally {
      setBusy(false)
    }
  }

  const handleReset = async () => {
    setErr(null)
    setMsg(null)

    if (!email.trim()) {
      setErr('Введи email, чтобы отправить ссылку для восстановления пароля.')
      return
    }

    setBusy(true)
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo:
          typeof window !== 'undefined'
            ? `${window.location.origin}/login?reset=1`
            : undefined,
      })
      if (error) throw error
      setMsg('Отправили письмо для восстановления пароля. Проверь почту.')
    } catch (e: any) {
      setErr(e?.message || 'Не удалось отправить письмо')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="min-h-screen bg-gradient-to-b from-[#F6FAFF] via-white to-[#F1F7FF] text-[#0B1B3A]">
      {/* soft blobs */}
      <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div className="absolute -top-44 -left-44 h-[560px] w-[560px] rounded-full bg-[#2E9BFF]/18 blur-[110px]" />
        <div className="absolute top-24 -right-40 h-[520px] w-[520px] rounded-full bg-[#7DD3FC]/20 blur-[120px]" />
        <div className="absolute bottom-[-220px] left-1/3 h-[520px] w-[520px] rounded-full bg-[#A5B4FC]/12 blur-[120px]" />
      </div>

      <div className="mx-auto flex min-h-screen max-w-6xl items-center justify-center px-4 py-12">
        <div className="w-full max-w-md">
          <Link href="/" className="text-sm text-slate-600 hover:text-[#0B1B3A]">
            ← На главную
          </Link>

          <div className="mt-6 rounded-3xl border border-slate-200/70 bg-white/75 p-6 shadow-[0_30px_90px_rgba(15,23,42,0.10)]">
            <h1 className="text-2xl font-semibold tracking-tight">Вход</h1>
            <p className="mt-2 text-sm text-slate-600">Войди, чтобы управлять таплинками.</p>

            <form className="mt-6 grid gap-3" onSubmit={handleLogin}>
              <Field label="Email" value={email} onChange={setEmail} placeholder="name@mail.ru" type="email" />
              <Field label="Пароль" value={password} onChange={setPassword} placeholder="Ваш пароль" type="password" />

              {err ? (
                <div className="rounded-2xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{err}</div>
              ) : null}
              {msg ? (
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">
                  {msg}
                </div>
              ) : null}

              <button
                disabled={busy || !canSubmit}
                className={[
                  'mt-2 rounded-2xl px-4 py-3 text-sm font-semibold text-white',
                  busy || !canSubmit ? 'bg-slate-300' : 'bg-[#2E9BFF] hover:opacity-95',
                ].join(' ')}
              >
                {busy ? 'Входим…' : 'Войти'}
              </button>

              <div className="mt-2 flex flex-col items-center justify-between gap-2 text-sm text-slate-600 sm:flex-row">
                <button type="button" onClick={handleReset} className="font-semibold text-[#0B1B3A] hover:underline">
                  Забыли пароль?
                </button>

                <div>
                  Нет аккаунта?{' '}
                  <Link
                    href={`/register?next=${encodeURIComponent(nextUrl)}`}
                    className="font-semibold text-[#0B1B3A] hover:underline"
                  >
                    Регистрация
                  </Link>
                </div>
              </div>
            </form>
          </div>

          <div className="mt-4 text-center text-xs text-slate-500">
            Нужны документы?{' '}
            <Link href="/legal" className="font-semibold text-[#0B1B3A] hover:underline">
              Смотреть все
            </Link>
          </div>
        </div>
      </div>
    </main>
  )
}

function Field(props: {
  label: string
  value: string
  onChange: (v: string) => void
  placeholder?: string
  type?: string
}) {
  return (
    <div>
      <div className="text-xs font-semibold text-slate-700">{props.label}</div>
      <input
        type={props.type ?? 'text'}
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
        placeholder={props.placeholder}
        className="mt-1 w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none focus:border-[#2E9BFF]/60"
      />
    </div>
  )
}
