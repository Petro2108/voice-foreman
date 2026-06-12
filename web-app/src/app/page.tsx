import Link from 'next/link'

const PLANS = [
  { name: 'Старт',   price: '990',   brigadiers: 3,    objects: 3,  badge: null,       color: 'border-gray-200' },
  { name: 'Про',     price: '1 990', brigadiers: 15,   objects: 20, badge: 'Популярный', color: 'border-blue-500' },
  { name: 'Бизнес',  price: '3 490', brigadiers: null, objects: null, badge: null,      color: 'border-gray-200' },
]

const FEATURES = [
  { icon: '🎙️', title: 'Голос → отчёт за 30 секунд', desc: 'Бригадир говорит — ИИ разбивает на пункты и отправляет директору' },
  { icon: '📋', title: 'Три типа отчётов', desc: 'Выполнено, Закупить, Проблема — каждый уходит нужным людям' },
  { icon: '📱', title: 'Без установки', desc: 'Открывается как сайт, устанавливается на экран телефона одним нажатием' },
  { icon: '🔴', title: 'Проблемы видны сразу', desc: 'Красный значок — директор видит нерешённые вопросы в реальном времени' },
  { icon: '📶', title: 'Работает без интернета', desc: 'Отчёт сохранится и отправится когда появится сеть' },
  { icon: '🛒', title: 'Завхоз видит закупки', desc: 'Список материалов автоматически попадает к ответственному за снабжение' },
]

const STEPS = [
  { n: '1', text: 'Директор регистрирует компанию и добавляет объекты' },
  { n: '2', text: 'Бригадир получает ссылку — открывает на телефоне' },
  { n: '3', text: 'Нажимает кнопку, говорит 30 секунд' },
  { n: '4', text: 'Директор видит структурированный отчёт мгновенно' },
]

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-white text-gray-900">
      {/* Nav */}
      <nav className="border-b px-6 py-4 flex items-center justify-between max-w-5xl mx-auto">
        <span className="font-bold text-xl">Голосовой Прораб</span>
        <div className="flex items-center gap-4">
          <Link href="#pricing" className="text-gray-500 hover:text-gray-900 text-sm hidden sm:block">Цены</Link>
          <Link href="/login" className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors">
            Попробовать бесплатно
          </Link>
        </div>
      </nav>

      {/* Hero */}
      <section className="max-w-5xl mx-auto px-6 py-20 text-center">
        <div className="inline-block bg-blue-50 text-blue-700 text-sm font-medium px-3 py-1 rounded-full mb-6">
          14 дней бесплатно · Без карты
        </div>
        <h1 className="text-5xl sm:text-6xl font-black tracking-tight mb-6 leading-tight">
          Бригадир говорит —<br />
          <span className="text-blue-600">директор видит</span>
        </h1>
        <p className="text-xl text-gray-500 max-w-2xl mx-auto mb-10">
          Голосовые отчёты с объекта за 30 секунд. ИИ структурирует и доставляет
          нужную информацию нужным людям — без звонков, WhatsApp и Excel.
        </p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <Link href="/login" className="bg-blue-600 text-white px-8 py-4 rounded-xl text-lg font-bold hover:bg-blue-700 transition-colors shadow-lg shadow-blue-200">
            Начать бесплатно →
          </Link>
          <a href="#how" className="px-8 py-4 rounded-xl text-lg font-medium text-gray-600 border-2 border-gray-200 hover:border-gray-300 transition-colors">
            Как это работает
          </a>
        </div>
        <p className="text-gray-400 text-sm mt-8">Для строительных компаний · монтажников · отделочников</p>
      </section>

      {/* Phone mockup */}
      <section className="max-w-5xl mx-auto px-6 pb-20">
        <div className="bg-gray-900 rounded-2xl p-6 text-white max-w-xs mx-auto shadow-2xl">
          <div className="text-xs text-gray-400 mb-4">Голосовой Прораб · Объект №12</div>
          <div className="flex gap-2 mb-6">
            {['✅ Выполнено', '🛒 Закупить', '⚠️ Проблема'].map((label, i) => (
              <button key={label} className={`flex-1 py-2 rounded-lg text-xs font-medium ${i === 1 ? 'bg-blue-600' : 'bg-gray-700 text-gray-300'}`}>
                {label}
              </button>
            ))}
          </div>
          <div className="flex flex-col items-center gap-3 mb-6">
            <div className="w-24 h-24 bg-red-500 rounded-full flex items-center justify-center text-3xl animate-pulse shadow-lg shadow-red-500/30">🎙️</div>
            <p className="text-sm text-gray-300">Запись: 18с</p>
          </div>
          <div className="bg-gray-800 rounded-xl p-3 text-sm">
            <p className="text-gray-400 text-xs mb-2">ИИ распознал:</p>
            <ul className="space-y-1">
              {['Цемент М400 — 20 мешков', 'Арматура 12мм — 50м', 'Сетка кладочная — 10м²'].map(item => (
                <li key={item} className="flex items-center gap-2"><span className="text-green-400">✓</span>{item}</li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="bg-gray-50 py-20">
        <div className="max-w-5xl mx-auto px-6">
          <h2 className="text-3xl font-black text-center mb-12">Как это работает</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {STEPS.map(step => (
              <div key={step.n} className="bg-white rounded-2xl p-6 border">
                <div className="w-10 h-10 bg-blue-600 text-white rounded-full flex items-center justify-center font-bold text-lg mb-4">{step.n}</div>
                <p className="text-gray-700">{step.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="max-w-5xl mx-auto px-6 py-20">
        <h2 className="text-3xl font-black text-center mb-12">Всё что нужно на стройке</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {FEATURES.map(f => (
            <div key={f.title} className="border rounded-2xl p-6 hover:shadow-md transition-shadow">
              <div className="text-3xl mb-3">{f.icon}</div>
              <h3 className="font-bold text-lg mb-1">{f.title}</h3>
              <p className="text-gray-500 text-sm">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="bg-gray-50 py-20">
        <div className="max-w-5xl mx-auto px-6">
          <h2 className="text-3xl font-black text-center mb-3">Тарифы</h2>
          <p className="text-center text-gray-500 mb-12">14 дней бесплатно на любом тарифе · Без привязки карты</p>
          <div className="grid sm:grid-cols-3 gap-6 max-w-3xl mx-auto">
            {PLANS.map(plan => (
              <div key={plan.name} className={`bg-white rounded-2xl border-2 p-6 relative ${plan.color}`}>
                {plan.badge && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-blue-600 text-white text-xs font-bold px-3 py-1 rounded-full">{plan.badge}</div>
                )}
                <h3 className="font-bold text-lg mb-1">{plan.name}</h3>
                <div className="text-3xl font-black mb-1">{plan.price} <span className="text-base font-normal text-gray-400">руб/мес</span></div>
                <ul className="text-sm text-gray-500 space-y-2 my-4">
                  <li>✓ {plan.brigadiers ? `до ${plan.brigadiers} бригадиров` : 'Без лимита бригадиров'}</li>
                  <li>✓ {plan.objects ? `до ${plan.objects} объектов` : 'Без лимита объектов'}</li>
                  <li>✓ Все 3 типа отчётов</li>
                  <li>✓ Дашборд директора</li>
                  <li>✓ Оффлайн-режим</li>
                </ul>
                <Link href="/login" className={`block text-center py-3 rounded-xl font-semibold text-sm transition-colors ${plan.badge ? 'bg-blue-600 text-white hover:bg-blue-700' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}>
                  Попробовать
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="max-w-5xl mx-auto px-6 py-20 text-center">
        <h2 className="text-4xl font-black mb-4">Готовы начать?</h2>
        <p className="text-gray-500 mb-8 text-lg">Первые 14 дней бесплатно. Настройка за 5 минут.</p>
        <Link href="/login" className="inline-block bg-blue-600 text-white px-10 py-4 rounded-xl text-xl font-bold hover:bg-blue-700 transition-colors shadow-xl shadow-blue-200">
          Начать бесплатно →
        </Link>
      </section>

      {/* Footer */}
      <footer className="border-t py-8 text-center text-gray-400 text-sm">
        <p>© 2026 Голосовой Прораб · <a href="mailto:support@voiceforeman.ru" className="hover:text-gray-600">support@voiceforeman.ru</a></p>
      </footer>
    </div>
  )
}
