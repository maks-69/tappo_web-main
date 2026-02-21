'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'

type LeadPayload = {
  product: string
  name: string
  company: string
  email: string
  phone: string
  message?: string
  consent: boolean
}

export default function Home() {
  // ---------- Cookie consent ----------
  const [cookieOpen, setCookieOpen] = useState(false)
  useEffect(() => {
    try {
      const v = localStorage.getItem('tappo_cookie_consent')
      if (!v) setCookieOpen(true)
    } catch {
      // ignore
    }
  }, [])
  const setCookieConsent = (val: 'accepted' | 'declined') => {
    try {
      localStorage.setItem('tappo_cookie_consent', val)
    } catch {
      // ignore
    }
    setCookieOpen(false)
  }

  // ---------- Lead modal ----------
  const [leadOpen, setLeadOpen] = useState(false)
  const [leadProduct, setLeadProduct] = useState<string>('')

  const openLead = (product: string) => {
    setLeadProduct(product)
    setLeadOpen(true)
  }

  return (
    <main className="min-h-screen bg-gradient-to-b from-[#F6FAFF] via-white to-[#F1F7FF] text-[#0B1B3A]">
      {/* soft blobs */}
      <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div className="absolute -top-44 -left-44 h-[560px] w-[560px] rounded-full bg-[#2E9BFF]/18 blur-[110px]" />
        <div className="absolute top-24 -right-40 h-[520px] w-[520px] rounded-full bg-[#7DD3FC]/20 blur-[120px]" />
        <div className="absolute bottom-[-220px] left-1/3 h-[520px] w-[520px] rounded-full bg-[#A5B4FC]/12 blur-[120px]" />
      </div>

      {/* Header */}
      <header className="sticky top-0 z-20 border-b border-slate-200/60 bg-white/70 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
          <Link href="/" className="text-lg font-semibold tracking-tight text-[#0B1B3A]">
            Tappo
          </Link>

          <nav className="hidden items-center gap-6 text-sm text-slate-600 md:flex">
            <a href="#how" className="hover:text-[#0B1B3A]">
              Как работает
            </a>
            <a href="#products" className="hover:text-[#0B1B3A]">
              NFC-метки
            </a>
            <a href="#pricing" className="hover:text-[#0B1B3A]">
              Тарифы
            </a>
            <a href="#faq" className="hover:text-[#0B1B3A]">
              FAQ
            </a>
            <Link href="/legal" className="hover:text-[#0B1B3A]">
              Документы
            </Link>
          </nav>

          <div className="flex items-center gap-2">
            <Link
              href="/login"
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm text-slate-800 hover:bg-slate-50"
            >
              Войти
            </Link>
            {/* ВАЖНО: теперь ведём на регистрацию */}
            <Link
              href="/register?next=/dashboard/create"
              className="rounded-xl bg-[#2E9BFF] px-4 py-2 text-sm font-semibold text-white hover:opacity-95"
            >
              Создать таплинк
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="mx-auto max-w-6xl px-4 py-14 md:py-20">
        <div className="grid gap-10 md:grid-cols-2 md:items-center">
          <div>
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-sky-200/60 bg-white/70 px-3 py-1 text-xs text-slate-700">
              <span className="h-2 w-2 rounded-full bg-[#2E9BFF]" />
              NFC для бизнеса • Таплинки • Отзывы • Аналитика
            </div>

            <h1 className="text-4xl font-semibold leading-tight tracking-tight text-[#0B1B3A] md:text-5xl">
              Один тап — и клиент делает то, что нужно бизнесу
            </h1>

            <p className="mt-4 text-base text-slate-600 md:text-lg">
              Tappo — платформа для NFC-меток и умных таплинков: отзывы, контакты, меню, ссылки, аналитика — всё
              управляется в личном кабинете.
            </p>

            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              <Link
                href="/register?next=/dashboard/create"
                className="rounded-2xl bg-[#2E9BFF] px-6 py-3 text-center text-sm font-semibold text-white hover:opacity-95"
              >
                Создать таплинк
              </Link>
              <Link
                href="/register?next=/dashboard"
                className="rounded-2xl border border-slate-200 bg-white px-6 py-3 text-center text-sm font-semibold text-slate-900 hover:bg-slate-50"
              >
                Регистрация
              </Link>
            </div>

            <div className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-2xl border border-slate-200/70 bg-white/75 p-4 shadow-sm">
                <div className="text-sm font-semibold text-[#0B1B3A]">Отзывы</div>
                <div className="mt-1 text-xs text-slate-600">Собирай и обрабатывай в ЛК</div>
              </div>
              <div className="rounded-2xl border border-slate-200/70 bg-white/75 p-4 shadow-sm">
                <div className="text-sm font-semibold text-[#0B1B3A]">Контакты</div>
                <div className="mt-1 text-xs text-slate-600">Соцсети, сайт, меню, прайс</div>
              </div>
              <div className="rounded-2xl border border-slate-200/70 bg-white/75 p-4 shadow-sm">
                <div className="text-sm font-semibold text-[#0B1B3A]">Аналитика</div>
                <div className="mt-1 text-xs text-slate-600">Просмотры, клики, конверсия</div>
              </div>
            </div>
          </div>

          {/* Mock */}
          <div className="rounded-3xl border border-slate-200/70 bg-white/65 p-6 shadow-[0_30px_90px_rgba(15,23,42,0.10)]">
            <div className="rounded-3xl border border-slate-200 bg-gradient-to-b from-white to-[#F3F8FF] p-4">
              <div className="mx-auto w-full max-w-sm">
                <div className="mb-4 flex items-center gap-3">
                  <div className="h-12 w-12 rounded-2xl bg-gradient-to-b from-[#2E9BFF]/25 to-[#2E9BFF]/10 border border-sky-200/60" />
                  <div>
                    <div className="text-sm font-semibold text-[#0B1B3A]">Кофейня “Tappo”</div>
                    <div className="text-xs text-slate-600">Нажми — и оставь отзыв</div>
                  </div>
                </div>

                <div className="grid gap-3">
                  <div className="rounded-2xl bg-[#2E9BFF] px-4 py-3 text-sm font-semibold text-white shadow-sm">
                    Оставить отзыв ⭐️
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900">
                    Меню
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900">
                    Контакты / WhatsApp
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900">
                    Мы в соцсетях
                  </div>
                </div>

                <div className="mt-6 text-center text-xs text-slate-500">Пример публичного таплинка</div>
              </div>
            </div>

            <div className="mt-4 text-xs text-slate-600">Подключим NFC-метку → “по тапу” открывается ваша страница.</div>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="border-t border-slate-200/70">
        <div className="mx-auto max-w-6xl px-4 py-14">
          <h2 className="text-2xl font-semibold tracking-tight text-[#0B1B3A] md:text-3xl">Как работает Tappo</h2>

          <div className="mt-8 grid gap-4 md:grid-cols-5">
            {[
              ['1', 'Получаешь NFC-метку', 'Наклейка/стойка для точки'],
              ['2', 'Клиент делает тап', 'Телефон касается метки'],
              ['3', 'Открывается таплинк', 'Страница с действиями'],
              ['4', 'Клиент оставляет отзыв', 'Или открывает меню/контакты'],
              ['5', 'Ты видишь аналитику', 'В ЛК: клики, просмотры, отзывы'],
            ].map(([n, t, d]) => (
              <div key={n} className="rounded-3xl border border-slate-200/70 bg-white/75 p-4 shadow-sm">
                <div className="text-xs text-slate-500">Шаг {n}</div>
                <div className="mt-2 text-sm font-semibold text-[#0B1B3A]">{t}</div>
                <div className="mt-1 text-xs text-slate-600">{d}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Products */}
      <section id="products" className="border-t border-slate-200/70">
        <div className="mx-auto max-w-6xl px-4 py-14">
          <h2 className="text-2xl font-semibold tracking-tight text-[#0B1B3A] md:text-3xl">NFC-метки</h2>
          <p className="mt-2 text-sm text-slate-600">
            Выбирай формат: личная визитка, наклейки для кафе/ресторанов или стенд для офлайн-точки.
          </p>

          <div className="mt-8 grid gap-4 md:grid-cols-3">
            <ProductCard
              title="NFC-наклейка «Визитка»"
              photo="Фото: компактная эпоксидная NFC-наклейка для телефона"
              forWho="Специалисты, мастера, предприниматели"
              price="990 ₽"
              cta="5 дизайнов Tappo"
              bullets={['1 NFC-наклейка (эпоксидная)', '5 фирменных дизайнов Tappo', '1 таплинк (база)', 'Подписка — по желанию']}
              onRequest={() => openLead('NFC-наклейка «Визитка»')}
            />

            <ProductCard
              title="Наклейки для кафе/ресторанов (10×10)"
              photo="Фото: крупная NFC-наклейка на столике/кассе"
              forWho="Кафе, рестораны, бары"
              price="от 990 ₽/шт"
              cta="Тираж от 10–20 шт"
              bullets={[
                'Эпоксидные NFC-наклейки 10×10 см',
                'Ваш макет (адаптация под печать включена)',
                'Минимальный тираж: 10–20 шт',
                '1 таплинк по умолчанию',
              ]}
              onRequest={() => openLead('Наклейки 10×10 для кафе/ресторанов')}
            />

            <ProductCard
              title="NFC-стенд (A6 / A5)"
              photo="Фото: настольный стенд у ресепшена/кассы"
              forWho="Барбершопы, салоны, офлайн-точки"
              price="4 990 ₽ / 5 990 ₽"
              cta="Флагман для точек"
              bullets={[
                'A6 — 4 990 ₽, A5 — 5 990 ₽',
                'Печать постера включена',
                'Постер: ваш макет / шаблон Tappo',
                'Дизайн постера — за доплату',
                'NFC-наклейка: 5 дизайнов Tappo (индивидуальные на стенд не делаем)',
              ]}
              onRequest={() => openLead('NFC-стенд (A6 / A5)')}
            />
          </div>
        </div>
      </section>

      {/* Pricing (оставляем как есть) */}
      <section id="pricing" className="border-t border-slate-200/70">
        <div className="mx-auto max-w-6xl px-4 py-14">
          <h2 className="text-2xl font-semibold tracking-tight text-[#0B1B3A] md:text-3xl">Тарифы</h2>
          <p className="mt-2 text-sm text-slate-600">Для старта сделай 1 таплинк и поставь метку на кассу/ресепшен.</p>

          <div className="mt-8 grid gap-4 md:grid-cols-3">
            <PriceCard
              name="Start"
              price="490 ₽/мес"
              items={['1 таплинк', 'Отзывы (базово)', 'Блоки: кнопки/текст/фото', 'Поддержка: чат']}
              primary
            />
            <PriceCard
              name="Business"
              price="990 ₽/мес"
              items={['до 5 таплинков', 'Аналитика по кликам', 'Брендирование', 'Экспорт отзывов']}
            />
            <PriceCard
              name="Pro"
              price="1990 ₽/мес"
              items={['до 20 таплинков', 'Команда (позже)', 'Расширенная аналитика', 'Приоритетная поддержка']}
            />
          </div>

          <div className="mt-6 rounded-3xl border border-slate-200/70 bg-white/75 p-5 text-sm text-slate-700 shadow-sm">
            <div className="font-semibold text-[#0B1B3A]">Почему подписка выгоднее QR?</div>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>NFC выглядит премиальнее и “в одну секунду” (без камеры).</li>
              <li>Ссылку можно менять в ЛК — не печатаешь заново.</li>
              <li>Есть аналитика и отзывы в одном месте.</li>
            </ul>
          </div>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <Link
              href="/register?next=/dashboard/create"
              className="rounded-2xl bg-[#2E9BFF] px-6 py-3 text-center text-sm font-semibold text-white hover:opacity-95"
            >
              Создать таплинк
            </Link>
            <Link
              href="/login"
              className="rounded-2xl border border-slate-200 bg-white px-6 py-3 text-center text-sm font-semibold text-slate-900 hover:bg-slate-50"
            >
              Войти в кабинет
            </Link>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="border-t border-slate-200/70">
        <div className="mx-auto max-w-6xl px-4 py-14">
          <h2 className="text-2xl font-semibold tracking-tight text-[#0B1B3A] md:text-3xl">FAQ</h2>

          <div className="mt-8 grid gap-4 md:grid-cols-2">
            <Faq
              q="Что нужно для начала?"
              a="Создать таплинк, привязать NFC-метку и поставить на кассу/ресепшен."
            />
            <Faq
              q="Можно ли менять ссылку без перепечати?"
              a="Да. Метка остаётся та же, ты меняешь контент в кабинете."
            />
            <Faq
              q="Нужен ли свой дизайн?"
              a="Для стенда можно использовать ваш макет (мы адаптируем под печать) или шаблон Tappo. Дизайн с нуля — отдельная услуга."
            />
            <Faq
              q="Можно ли сделать наклейки с нашим дизайном?"
              a="Да, для наклеек 10×10 это возможно при минимальном тираже (от 10–20 шт). Для стендов используем фирменные наклейки Tappo."
            />
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-200/70">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-10 md:flex-row md:items-center md:justify-between">
          <div className="text-sm text-slate-600">© {new Date().getFullYear()} Tappo — NFC-таплинки для бизнеса</div>
          <div className="flex flex-wrap items-center gap-3 text-sm text-slate-600">
            <Link href="/legal" className="hover:text-[#0B1B3A]">
              Документы
            </Link>
            <Link href="/login" className="hover:text-[#0B1B3A]">
              Войти
            </Link>
            <Link href="/register?next=/dashboard" className="hover:text-[#0B1B3A]">
              Регистрация
            </Link>
          </div>
        </div>
      </footer>

      {/* Lead Modal */}
      <LeadModal open={leadOpen} product={leadProduct} onClose={() => setLeadOpen(false)} />

      {/* Cookie banner */}
      {cookieOpen ? (
        <div className="fixed bottom-4 left-0 right-0 z-50 px-4">
          <div className="mx-auto max-w-6xl rounded-3xl border border-slate-200/70 bg-white/90 p-4 shadow-[0_20px_70px_rgba(15,23,42,0.15)] backdrop-blur">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div className="text-sm text-slate-700">
                Мы используем cookies для работы сайта и аналитики.{' '}
                <Link href="/legal/cookies" className="font-semibold text-[#0B1B3A] hover:underline">
                  Подробнее
                </Link>
                .
              </div>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-end">
                <button
                  onClick={() => setCookieConsent('declined')}
                  className="rounded-2xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-50"
                >
                  Отказаться
                </button>
                <button
                  onClick={() => setCookieConsent('accepted')}
                  className="rounded-2xl bg-[#2E9BFF] px-4 py-2 text-sm font-semibold text-white hover:opacity-95"
                >
                  Принять
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </main>
  )
}

function ProductCard(props: {
  title: string
  photo: string
  forWho: string
  price: string
  cta: string
  bullets?: string[]
  onRequest: () => void
}) {
  return (
    <div className="flex h-full flex-col rounded-3xl border border-slate-200/70 bg-white/75 p-5 shadow-sm">
      {/* Header */}
      <div className="text-sm font-semibold text-[#0B1B3A]">{props.title}</div>

      {/* Image placeholder */}
      <div className="mt-2 rounded-2xl border border-slate-200 bg-[#F3F8FF] p-4 text-xs text-slate-600">
        {props.photo}
      </div>

      {/* Who */}
      <div className="mt-3 text-xs text-slate-500">Кому подходит</div>
      <div className="text-sm text-slate-800">{props.forWho}</div>

      {/* Bullets */}
      {props.bullets?.length ? (
        <ul className="mt-3 space-y-1 text-xs text-slate-700">
          {props.bullets.map((x) => (
            <li key={x} className="flex gap-2">
              <span className="text-slate-400">•</span>
              <span>{x}</span>
            </li>
          ))}
        </ul>
      ) : null}

      {/* Bottom (price + button always at same level) */}
      <div className="mt-auto pt-4">
        <div className="flex items-center justify-between">
          <div className="text-sm font-semibold text-[#0B1B3A]">{props.price}</div>
          <div className="text-xs text-slate-500">{props.cta}</div>
        </div>

        <button
          onClick={props.onRequest}
          className="mt-3 block w-full rounded-2xl bg-[#0B1B3A] px-4 py-3 text-center text-sm font-semibold text-white hover:opacity-95"
        >
          Оставить заявку
        </button>
      </div>
    </div>
  )
}


function PriceCard(props: { name: string; price: string; items: string[]; primary?: boolean }) {
  return (
    <div
      className={[
        'rounded-3xl border p-5 shadow-sm',
        props.primary ? 'border-[#2E9BFF]/35 bg-white text-[#0B1B3A]' : 'border-slate-200/70 bg-white/75 text-[#0B1B3A]',
      ].join(' ')}
    >
      <div className="flex items-center justify-between">
        <div className="text-sm font-semibold">{props.name}</div>
        <div className="text-sm font-semibold">{props.price}</div>
      </div>

      <ul className="mt-4 space-y-2 text-sm text-slate-700">
        {props.items.map((x) => (
          <li key={x} className="flex gap-2">
            <span className="text-slate-400">•</span>
            <span>{x}</span>
          </li>
        ))}
      </ul>

      <div className="mt-5">
        <Link
          href="/register"
          className={[
            'block rounded-2xl px-4 py-3 text-center text-sm font-semibold',
            props.primary ? 'bg-[#2E9BFF] text-white hover:opacity-95' : 'bg-[#0B1B3A] text-white hover:opacity-95',
          ].join(' ')}
        >
          Начать
        </Link>
      </div>
    </div>
  )
}

function Faq(props: { q: string; a: string }) {
  return (
    <div className="rounded-3xl border border-slate-200/70 bg-white/75 p-5 shadow-sm">
      <div className="text-sm font-semibold text-[#0B1B3A]">{props.q}</div>
      <div className="mt-2 text-sm text-slate-600">{props.a}</div>
    </div>
  )
}

function LeadModal(props: { open: boolean; product: string; onClose: () => void }) {
  const [busy, setBusy] = useState(false)
  const [ok, setOk] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)

  const [name, setName] = useState('')
  const [company, setCompany] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [message, setMessage] = useState('')
  const [consent, setConsent] = useState(false)

  useEffect(() => {
    if (!props.open) return
    setOk(null)
    setErr(null)
    setBusy(false)
    setName('')
    setCompany('')
    setEmail('')
    setPhone('')
    setMessage('')
    setConsent(false)
  }, [props.open, props.product])

  const canSubmit = useMemo(() => {
    if (!props.product) return false
    if (!name.trim()) return false
    if (!company.trim()) return false
    if (!email.trim()) return false
    if (!phone.trim()) return false
    if (!consent) return false
    return true
  }, [props.product, name, company, email, phone, consent])

  const submit = async () => {
    setErr(null)
    setOk(null)

    if (!canSubmit) {
      setErr('Заполни все поля и поставь галочку согласия.')
      return
    }

    const payload: LeadPayload = {
      product: props.product,
      name: name.trim(),
      company: company.trim(),
      email: email.trim(),
      phone: phone.trim(),
      message: message.trim() || undefined,
      consent,
    }

    setBusy(true)
    try {
      const res = await fetch('/api/leads', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!res.ok) throw new Error('Request failed')
      setOk('Заявка отправлена. Мы свяжемся с вами в ближайшее время.')
    } catch {
      setErr('Не удалось отправить заявку. Попробуй ещё раз.')
    } finally {
      setBusy(false)
    }
  }

  if (!props.open) return null

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center px-4">
      <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={props.onClose} />
      <div className="relative w-full max-w-lg rounded-3xl border border-slate-200/70 bg-white p-6 shadow-[0_30px_120px_rgba(15,23,42,0.35)]">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="text-sm text-slate-500">Заявка на продукт</div>
            <div className="mt-1 text-xl font-semibold text-[#0B1B3A]">{props.product}</div>
          </div>
          <button
            onClick={props.onClose}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        <div className="mt-5 grid gap-3">
          <Field label="Имя" value={name} onChange={setName} placeholder="Иван" />
          <Field label="Компания" value={company} onChange={setCompany} placeholder="Барбершоп FadeAfro" />
          <Field label="Почта" value={email} onChange={setEmail} placeholder="name@mail.ru" type="email" />
          <Field label="Телефон" value={phone} onChange={setPhone} placeholder="+7 999 000-00-00" />
          <div>
            <div className="text-xs font-semibold text-slate-700">Комментарий (необязательно)</div>
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="mt-1 w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none focus:border-[#2E9BFF]/60"
              rows={3}
              placeholder="Например: 2 стенда A6, свой макет, хотим подключить отзывы"
            />
          </div>

          <label className="mt-1 flex cursor-pointer items-start gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3">
            <input
              type="checkbox"
              className="mt-1 h-4 w-4"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
            />
            <span className="text-xs text-slate-700">
              Я согласен на обработку персональных данных и принимаю{' '}
              <Link href="/legal/privacy" className="font-semibold text-[#0B1B3A] hover:underline">
                политику конфиденциальности
              </Link>
              .
            </span>
          </label>

          {err ? <div className="rounded-2xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{err}</div> : null}
          {ok ? <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">{ok}</div> : null}

          <button
            disabled={busy || !canSubmit}
            onClick={submit}
            className={[
              'mt-1 rounded-2xl px-4 py-3 text-sm font-semibold text-white',
              busy || !canSubmit ? 'bg-slate-300' : 'bg-[#2E9BFF] hover:opacity-95',
            ].join(' ')}
          >
            {busy ? 'Отправляем…' : 'Отправить заявку'}
          </button>

          <div className="text-xs text-slate-500">
            Нажимая «Отправить заявку», вы подтверждаете согласие на обработку данных.
          </div>
        </div>
      </div>
    </div>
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
