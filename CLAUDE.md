# VoiceForeman — Голосовой Прораб

Мобильное приложение для строительных и монтажных бригад (застройщики выставочных стендов, отделочники, монтажники). Бригадир фиксирует голосом состояние объекта прямо на месте — что сделано, что закупить, какие проблемы. ИИ структурирует отчёт и доставляет нужную информацию нужным людям.

**Стек полностью бесплатный** — Groq API + Supabase + FCM.

**Спецификация:** [docs/superpowers/specs/2026-05-30-voice-foreman-design.md](docs/superpowers/specs/2026-05-30-voice-foreman-design.md)

## Роли

| Роль | Видит | Делает |
|---|---|---|
| **Бригадир** | Только свои объекты | Записывает голосовые отчёты, прикрепляет фото |
| **Менеджер по застройке** | Только свои объекты | Просматривает все отчёты по своим объектам, комментирует |
| **Директор** | Все объекты организации | Полный доступ + управление пользователями |
| **Завхоз** | Только списки закупок | Подтверждает статус позиций (в пути / куплено / нет) |

## Типы отчётов

Бригадир нажимает одну из трёх кнопок на экране объекта:

- `[✅ Выполнено]` — список выполненных работ → уходит директору и менеджеру
- `[🛒 Закупить]` — список материалов с кол-вом и единицами → уходит директору, менеджеру и завхозу
- `[⚠️ Проблема]` — список косяков и недоработок → уходит директору и менеджеру

## Стек технологий

| Уровень | Технология | Бесплатный лимит |
|---|---|---|
| Мобильное приложение | Flutter (iOS + Android) | бесплатно |
| База данных + реальное время | Supabase Postgres + Realtime | 500MB, бесплатно |
| Хранение аудио и фото | Supabase Storage | 1GB, бесплатно |
| Серверная логика | Supabase Edge Functions (Deno/TS) | бесплатно |
| Аутентификация | Supabase Auth (Google Sign-In) | бесплатно |
| Транскрипция голоса | Groq Whisper large-v3 | 28 800 сек/день бесплатно |
| Структурирование текста | Groq Llama 3.1 70B | 14 400 токенов/мин бесплатно |
| Push-уведомления | Firebase Cloud Messaging | бесплатно |

## Архитектура

```
Flutter App
    │
    ├── Supabase Auth (вход через Google)
    ├── Supabase Realtime (обновления в реальном времени)
    ├── Supabase Storage (аудио + фото)
    └── Supabase Edge Functions (Deno)
            ├── transcribe(audioUrl)              → Groq Whisper API
            ├── structureReport(text, type, ...)  → Groq Llama 3.1 API
            └── sendNotifications(reportId)       → Firebase FCM
```

## Схема базы данных (PostgreSQL)

```sql
-- Организации
organizations (id, name, created_at)

-- Объекты (стенды, площадки, помещения)
objects (
  id, organization_id, name, address,
  status,   -- 'активный' | 'завершён' | 'архив'
  created_at
)

-- Профили пользователей и роли
profiles (
  id, user_id, organization_id,
  role,       -- 'brigadier' | 'manager' | 'director' | 'storekeeper'
  name, fcm_token
)

-- Назначение пользователей на объекты
object_assignments (id, object_id, user_id, assigned_at)

-- Отчёты (голосовые записи)
reports (
  id, object_id, author_id,
  type,        -- 'done' | 'purchase' | 'issue'
  audio_url, transcript, created_at
)

-- Позиции отчёта (структурированные ИИ)
report_items (
  id, report_id,
  text,              -- название работы / проблемы / материала
  quantity, unit,    -- только для type='purchase'
  status,            -- 'новое' | 'принято' | 'в_пути' | 'куплено'
  photo_url          -- опциональное фото
)
```

## Экраны приложения

### Бригадир
1. **Мои объекты** — список назначенных объектов
2. **Объект** — три кнопки типа отчёта + лента своих отчётов
3. **Запись голоса** — полноэкранный режим, стриминг транскрипции
4. **Редактирование** — правка позиций до отправки
5. **Профиль**

### Директор / Менеджер
1. **Дашборд** — все объекты, красный значок при нерешённых проблемах
2. **Объект** — вкладки: Выполнено | Закупки | Проблемы
3. **Отчёт** — позиции, фото, аудиоплеер
4. **Управление** *(только директор)* — пользователи, роли, объекты

### Завхоз
1. **Список закупок** — все неподтверждённые позиции, группировка по объекту
2. **Позиция** — детали + кнопки: В пути / Куплено / Нет в наличии

## Edge Functions

### `transcribe(audioUrl)`
- Скачивает аудио из Supabase Storage
- POST в Groq Whisper API (`whisper-large-v3`, `language: ru`)
- Передаёт текст в `structureReport()`

### `structureReport(text, type, objectId, userId)`
- POST в Groq Chat API (`llama-3.1-70b-versatile`)
- Промпт зависит от типа:
  - `done` → `[{text}]`
  - `purchase` → `[{name, quantity, unit}]`
  - `issue` → `[{text}]`
- Записывает в `reports` + `report_items` → Realtime-обновление

### `sendNotifications(reportId)`
- Определяет получателей по роли и объекту
- Рассылает FCM push-уведомления через Firebase

## Этапы разработки

### Этап 1 — MVP
- Адаптация схемы БД (organizations, objects, reports, report_items)
- Роли: Бригадир + Директор
- Тип отчёта: только "Закупить"
- Запись голоса → транскрипция → структурирование
- Дашборд директора

### Этап 2 — Полный функционал
- Все 4 роли + RLS-политики
- Все 3 типа отчётов
- Push-уведомления (FCM)
- Статусы закупок для завхоза
- Менеджер по застройке

### Этап 3 — Полировка
- Фото к отчётам
- Фильтры и поиск на дашборде
- Аудиоплеер в отчёте
- Экспорт списка закупок в PDF
- Публикация в Google Play / App Store

## Команды разработки

```bash
# Flutter
flutter run                                   # запуск на эмуляторе
flutter build apk                             # сборка Android
flutter build ios                             # сборка iOS

# Supabase
supabase start                                # локальный эмулятор
supabase functions deploy transcribe          # деплой функции транскрипции
supabase functions deploy structure-report    # деплой функции структурирования
supabase functions deploy send-notifications  # деплой функции уведомлений
supabase db push                              # применить миграции
```

## Переменные окружения (Edge Functions)

```
GROQ_API_KEY=...
SUPABASE_URL=...
SUPABASE_SERVICE_ROLE_KEY=...
FIREBASE_SERVER_KEY=...
```
