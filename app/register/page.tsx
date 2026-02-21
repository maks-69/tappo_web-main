'use client'

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'
import { supabase } from '@/lib/supabaseClient'

export default function RegisterPage() {
  const router = useRouter()
  const sp = useSearchParams()
  const nextUrl = sp.get('next') || '/dashboard'

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  const [consent, setConsent] = useState(false)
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
    if (!name.trim()) return false
    if (!email.trim()) return false
    if (!password.trim()) return false
    if (password.trim().length < 6) return false
    if (!consent) return false
    return true
  }, [name, email, password, consent])

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault()
    setErr(null)
    setMsg(null)

    if (!canSubmit) {
      setErr('Заполни все поля и поставь галочку согласия.')
      return
    }

    setBusy(true)
    try {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password: password.trim(),
        options: {
          data: {
            name: name.trim(),
          },
        },
      })

      if (error) throw error

      // Если подтверждение email включено — session обычно null.
      if (data.session) {
        router.replace(nextUrl)
        return
      }

      setMsg('Готово! Проверь почту и подтверди email. После подтверждения зайди в аккаунт.')
    } catch (e: any) {
      setErr(e?.message || 'Ошибка регистрации')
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
            <h1 className="text-2xl font-semibold tracking-tight">Регистрация</h1>
            <p className="mt-2 text-sm text-slate-600">Создай аккаунт, чтобы сделать свой таплинк.</p>

            <form className="mt-6 grid gap-3" onSubmit={handleRegister}>
              <Field label="Имя" value={name} onChange={setName} placeholder="Иван" />
              <Field label="Email" value={email} onChange={setEmail} placeholder="name@mail.ru" type="email" />
              <Field
                label="Пароль"
                value={password}
                onChange={setPassword}
                placeholder="Минимум 6 символов"
                type="password"
              />

              <label className="mt-1 flex cursor-pointer items-start gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3">
                <input
                  type="checkbox"
                  className="mt-1 h-4 w-4"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                />
                <span className="text-xs text-slate-700">
                  Я согласен на обработку персональных данных и принимаю{' '}
                  <Link href="/legal/terms" className="font-semibold text-[#0B1B3A] hover:underline">
                    пользовательское соглашение
                  </Link>{' '}
                  и{' '}
                  <Link href="/legal/privacy" className="font-semibold text-[#0B1B3A] hover:underline">
                    политику конфиденциальности
                  </Link>
                  .
                </span>
              </label>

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
                {busy ? 'Создаём аккаунт…' : 'Создать аккаунт'}
              </button>

              <div className="mt-2 text-center text-sm text-slate-600">
                Уже есть аккаунт?{' '}
                <Link
                  href={`/login?next=${encodeURIComponent(nextUrl)}`}
                  className="font-semibold text-[#0B1B3A] hover:underline"
                >
                  Войти
                </Link>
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
