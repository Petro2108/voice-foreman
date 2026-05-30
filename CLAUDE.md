# ZakazApp — Голосовой помощник закупок

Мобильное приложение для командной работы со списками стройматериалов и электрооборудования. Пользователь наговаривает голосом что нужно купить, приложение транскрибирует, структурирует в таблицу и ищет цены по магазинам Гомеля.

**Стек полностью бесплатный** — Groq API + Supabase.

## Стек технологий

| Уровень | Технология | Бесплатный лимит |
|---|---|---|
| Мобильное приложение | Flutter (iOS + Android) | бесплатно |
| База данных + реальное время | Supabase Postgres + Realtime | 500MB, бесплатно |
| Хранение аудио | Supabase Storage | 1GB, бесплатно |
| Серверная логика | Supabase Edge Functions (Deno/TS) | бесплатно |
| Аутентификация | Supabase Auth (Google Sign-In) | бесплатно |
| Транскрипция голоса | Groq Whisper large-v3 | 28 800 сек/день бесплатно |
| Структурирование текста | Groq Llama 3.1 70B | 14 400 токенов/мин бесплатно |

## Архитектура

```
Flutter App
    │
    ├── Supabase Auth (вход через Google)
    ├── Supabase Realtime (синхронизация команды)
    ├── Supabase Storage (аудиофайлы)
    └── Supabase Edge Functions (Deno)
            ├── transcribe()     → Groq Whisper API
            ├── structureList()  → Groq Llama 3.1 API
            └── fetchPrices()    → парсинг магазинов
```

## Схема базы данных (PostgreSQL)

```sql
-- Команды
teams (id, name, invite_code, created_at)

-- Участники команды
team_members (id, team_id, user_id, joined_at)

-- Проекты закупок
projects (id, team_id, name, created_by, created_at, archived)

-- Позиции списка
items (
  id, project_id, name, quantity, unit,
  status,       -- 'нужно купить' | 'куплено'
  added_by, added_at
)

-- Цены по магазинам
prices (
  id, item_id, project_id, store,
  price, currency, url, available, updated_at
)
```

## Магазины для парсинга (Гомель)

### Стройматериалы
- **ОМА** — oma.by
- **Материк** — materik.by

### Электрика
- **KSK** — сайт уточняется
- **Build** — сайт уточняется
- **Шестой элемент** — сайт уточняется

## Экраны приложения

1. **Список проектов** — все закупки команды
2. **Список позиций** — таблица (название, кол-во, ед., статус) + кнопка микрофона
3. **Запись голоса** — полноэкранный режим, стриминг транскрипции, предпросмотр
4. **Цены — таблица** — сравнение по всем магазинам, минимальная цена выделена
5. **Цены — по магазинам** — группировка для удобства закупки

## Edge Functions

### `transcribe(audioUrl)`
- Скачивает аудио из Supabase Storage
- POST в Groq Whisper API (`whisper-large-v3`, `language: ru`)
- Передаёт текст в `structureList()`

### `structureList(text, projectId, userId)`
- POST в Groq Chat API (`llama-3.1-70b-versatile`)
- Промпт: извлечь список материалов в JSON `[{name, quantity, unit}]`
- Записывает позиции в таблицу `items` → Realtime синхронизация команды

### `fetchPrices(projectId)`
- Ручной вызов из приложения
- Параллельный парсинг всех 5 магазинов
- Время ~30-60 сек, сохраняет в таблицу `prices`

## Этапы разработки

### Этап 1 — MVP
- Запись голоса + транскрипция (Groq Whisper)
- Структурирование списка (Groq Llama)
- Вход через Google аккаунт
- Ручное редактирование списка
- Парсинг одного магазина (ОМА)

### Этап 2 — Полный функционал
- Все 5 магазинов
- Сравнительная таблица + группировка по магазинам
- Синхронизация в реальном времени
- Статусы позиций

### Этап 3 — Полировка
- Push-уведомления
- Экспорт в PDF/Excel
- Публикация в App Store и Google Play

## Команды разработки

```bash
# Flutter
flutter run                          # запуск на эмуляторе
flutter build apk                    # сборка Android
flutter build ios                    # сборка iOS

# Supabase
supabase start                       # локальный эмулятор
supabase functions deploy transcribe # деплой функции
supabase db push                     # применить миграции
```

## Переменные окружения (Edge Functions)

```
GROQ_API_KEY=...
SUPABASE_URL=...
SUPABASE_SERVICE_ROLE_KEY=...
```
