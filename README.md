# Голосовой Прораб — VoiceForeman

SaaS-приложение для строительных и монтажных бригад. Бригадир фиксирует состояние объекта голосом — ИИ структурирует отчёт и мгновенно доставляет нужную информацию нужным людям.

**Стек полностью бесплатный:** Groq API + Supabase + Next.js PWA

---

## Что уже построено

### Next.js PWA (`web-app/`)

| Экран | Путь | Роль |
|---|---|---|
| Лендинг с ценами | `/` | Все |
| Вход через Google | `/login` | Все |
| Создание организации | `/onboarding` | Директор |
| Дашборд (Realtime) | `/dashboard` | Директор / Менеджер |
| Создать объект | `/objects/new` | Директор |
| Детали объекта + вкладки | `/objects/[id]` | Все роли |
| Запись голосового отчёта | `/record/[objectId]` | Бригадир |
| Вступить по инвайт-ссылке | `/join/[code]` | Бригадир |
| Stripe подписка | `/api/stripe/checkout` | — |
| Stripe webhook | `/api/stripe/webhook` | — |

### База данных (`supabase/migrations/`)

- `20260612000001` — схема: organizations, objects, profiles, object_assignments, reports, report_items
- `20260612000002` — RLS-политики (изоляция по организации, доступ по роли)
- `20260612000003` — invite_code на таблице objects

### Edge Functions (`supabase/functions/`)

- `transcribe` — Groq Whisper large-v3 (транскрипция) → Groq Llama 3.3-70b (структурирование) → запись в БД

---

## Роли и доступ

| Роль | Видит | Делает |
|---|---|---|
| **Бригадир** | Свои объекты | Записывает голосовые отчёты |
| **Менеджер** | Свои объекты | Просматривает отчёты, комментирует |
| **Директор** | Все объекты орг | Полный доступ, управление |
| **Завхоз** | Только закупки | Обновляет статус позиций |

## Типы отчётов

- `✅ Выполнено` — список выполненных работ
- `🛒 Закупить` — материалы с количеством и единицами
- `⚠️ Проблема` — косяки и недоработки

---

## Стек

| Уровень | Технология |
|---|---|
| Web PWA | Next.js 16 + TypeScript + Tailwind CSS |
| База данных | Supabase Postgres + Realtime |
| Аутентификация | Supabase Auth (Google OAuth) |
| Хранение аудио | Supabase Storage |
| Серверная логика | Supabase Edge Functions (Deno) |
| Транскрипция | Groq Whisper large-v3 |
| ИИ структурирование | Groq Llama 3.3-70b-versatile |
| Подписки | Stripe |
| Оффлайн | Service Worker + IndexedDB + Background Sync |

---

## Быстрый старт

```bash
cd web-app
npm install
npm run dev        # http://localhost:3000
```

### Переменные окружения (`web-app/.env.local`)

```env
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
GROQ_API_KEY=
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=
STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=
STRIPE_PRICE_STARTER=
STRIPE_PRICE_PRO=
STRIPE_PRICE_BUSINESS=
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

### Supabase

```bash
supabase db push                              # применить миграции
supabase functions deploy transcribe          # деплой Edge Function
supabase secrets set GROQ_API_KEY=...         # секреты для функции
```

---

## Архитектура

```
Browser / PWA
    │
    ├── Supabase Auth (Google OAuth)
    ├── Supabase Realtime (live обновления)
    ├── Supabase Storage (аудио файлы)
    └── Supabase Edge Functions
            ├── transcribe(audioPath, type)
            │       ├── Groq Whisper → текст
            │       └── Groq Llama → структурированный JSON
            └── sendNotifications(reportId) → FCM [в разработке]
```

---

## Исследования и документация

- [Маркет-ресёрч: 4 агента](docs/research/2026-05-30-voiceforeman-research.md)
- [Спецификация продукта](docs/superpowers/specs/2026-05-30-voice-foreman-design.md)
- [MVP план Phase 1](docs/superpowers/plans/2026-05-30-voiceforeman-phase1-mvp.md)

---

## Этапы разработки

### ✅ Этап 1 — MVP (выполнен)
- Next.js PWA с полным стеком
- Все экраны для бригадира и директора
- Голосовая запись → транскрипция → структурирование через ИИ
- Инвайт-система для бригадиров
- Подписки через Stripe
- Оффлайн-режим

### 🔲 Этап 2 — Полный функционал
- Все 4 роли + push-уведомления (FCM)
- Экран завхоза (управление статусами закупок)
- Менеджер по застройке
- Назначение объектов пользователям из дашборда

### 🔲 Этап 3 — Полировка
- Фото к отчётам
- Фильтры и поиск
- Аудиоплеер в отчёте
- Экспорт закупок в PDF
- Публикация Flutter-версии в Google Play

---

© 2026 VoiceForeman
