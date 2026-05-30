# ZakazApp — Дизайн-спецификация

**Дата:** 2026-05-21  
**Обновлено:** 2026-05-22  
**Статус:** Утверждён

---

## Обзор продукта

Мобильное приложение для командной работы со списками закупок стройматериалов и электрооборудования. Пользователь наговаривает голосом что нужно купить, приложение транскрибирует речь, структурирует в таблицу позиций и ищет цены по магазинам Гомеля, Беларусь.

**Целевая аудитория:** Небольшая бригада/команда строителей (2-10 человек).  
**Платформы:** Android, iOS.  
**Стоимость эксплуатации:** $0/мес (все сервисы на бесплатных тарифах).

---

## Стек технологий

| Уровень | Технология | Бесплатный лимит |
|---|---|---|
| Мобильное приложение | Flutter | — |
| База данных + реальное время | Supabase Postgres + Realtime | 500MB DB, бесплатно |
| Хранение аудио | Supabase Storage | 1GB, бесплатно |
| Серверная логика | Supabase Edge Functions (Deno/TS) | 500k вызовов/мес |
| Аутентификация | Supabase Auth + Google Sign-In | 50k пользователей |
| Транскрипция голоса | Groq Whisper large-v3 | 28 800 сек/день |
| Структурирование текста | Groq Llama 3.1 70B | 14 400 токенов/мин |

---

## Архитектура системы

### Поток данных

```
1. Запись голоса (Flutter)
   → Supabase Storage (аудиофайл)
   → Edge Function: transcribe()
   → Groq Whisper API (whisper-large-v3, ru)
   → сырой текст на русском

2. Структурирование
   → Edge Function: structure-list()
   → Groq Chat API (llama-3.1-70b-versatile)
   → JSON [{name, quantity, unit}]
   → Supabase таблица items
   → Realtime → все участники команды видят обновление

3. Поиск цен (по запросу пользователя)
   → Edge Function: fetch-prices()
   → Параллельный парсинг 5 магазинов (Promise.all)
   → Supabase таблица prices
   → Отображение в таблице сравнения и по магазинам
```

---

## Модель данных (PostgreSQL)

```sql
-- Команды
CREATE TABLE teams (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  invite_code TEXT UNIQUE NOT NULL,  -- 6 символов
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Участники команды
CREATE TABLE team_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id UUID REFERENCES teams(id),
  user_id UUID REFERENCES auth.users(id),
  joined_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(team_id, user_id)
);

-- Проекты закупок
CREATE TABLE projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id UUID REFERENCES teams(id),
  name TEXT NOT NULL,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ DEFAULT now(),
  archived BOOLEAN DEFAULT false
);

-- Позиции списка
CREATE TABLE items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES projects(id),
  name TEXT NOT NULL,
  quantity NUMERIC NOT NULL DEFAULT 1,
  unit TEXT NOT NULL DEFAULT 'шт',
  status TEXT NOT NULL DEFAULT 'нужно купить',
  added_by UUID REFERENCES auth.users(id),
  added_at TIMESTAMPTZ DEFAULT now()
);

-- Цены по магазинам
CREATE TABLE prices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id UUID REFERENCES items(id),
  project_id UUID REFERENCES projects(id),
  store TEXT NOT NULL,
  price NUMERIC,
  currency TEXT DEFAULT 'BYN',
  url TEXT,
  available BOOLEAN DEFAULT true,
  updated_at TIMESTAMPTZ DEFAULT now()
);
```

**RLS:** каждый пользователь видит только данные команды, в которой состоит.

---

## Экраны приложения

### 1. Вход
- Кнопка "Войти через Google"
- После входа: создать команду или ввести код приглашения

### 2. Список проектов
- Карточки проектов с именем и счётчиком активных позиций
- FAB — создать новый проект
- Аватары участников команды вверху

### 3. Список позиций проекта
- Таблица: Название | Кол-во | Ед. | Статус (чекбокс)
- Свайп по строке — удалить / редактировать
- FAB — кнопка микрофона
- Кнопка "Найти цены" в AppBar
- Realtime: новые позиции появляются без перезагрузки

### 4. Запись голоса
- Полноэкранный режим, анимация звуковой волны
- Кнопка "Стоп"
- После остановки — индикатор "Обрабатываю..." (~3-5 сек)
- Предпросмотр распознанных позиций списком
- Кнопки: "Добавить всё" / "Редактировать" / "Записать снова"

### 5. Цены — сравнительная таблица
- Строки — позиции из списка, столбцы — магазины
- Зелёная подсветка минимальной цены
- Серый текст "—" для "нет в наличии"
- Дата последнего обновления

### 6. Цены — по магазинам
- Список магазинов с итоговой суммой закупки
- Внутри каждого — позиции с ценами
- Кнопка "Поделиться" — текст для мессенджера

---

## Edge Functions

### `transcribe` (Storage trigger)
- Скачивает аудиофайл из Supabase Storage
- POST в Groq: `model: whisper-large-v3`, `language: ru`
- Передаёт текст и projectId в `structure-list`
- Удаляет аудиофайл после обработки

### `structure-list` (HTTP callable)
- POST в Groq: `model: llama-3.1-70b-versatile`
- Промпт извлекает JSON массив `[{name, quantity, unit}]`
- Записывает позиции в таблицу `items`
- Возвращает массив для предпросмотра в приложении

### `fetch-prices` (HTTP callable)
- Принимает `projectId`
- Загружает все `items` проекта
- Запускает все парсеры параллельно через `Promise.all()`
- Каждый парсер: поисковый запрос → парсинг HTML → цена + URL
- Сохраняет результаты в таблицу `prices`

---

## Магазины для парсинга

| Магазин | Категория | Сайт | Метод |
|---|---|---|---|
| ОМА | Стройматериалы | oma.by | fetch + DOMParser |
| Материк | Стройматериалы/электрика | materik.by | fetch + DOMParser |
| KSK | Электрика | уточняется | уточняется |
| Build | Электрика | уточняется | уточняется |
| Шестой элемент | Электрика | уточняется | уточняется |

**Fallback:** магазины без онлайн-каталога — ручной ввод прайс-листа в настройках команды.

---

## Обработка ошибок

| Ситуация | Поведение |
|---|---|
| Магазин недоступен | Последние известные цены с датой |
| Позиция не найдена | "—" (нет в наличии) |
| Groq не распознал | "Не удалось распознать, попробуйте ещё раз" |
| Нет интернета | Supabase офлайн-кэш, запись сохраняется локально |
| Edge Function timeout | Повторная попытка, уведомление пользователю |

---

## Этапы разработки

### Этап 1 — MVP (4-6 недель)
Голос → транскрипция (Groq Whisper) → структурирование (Groq Llama) → список → цены одного магазина (ОМА). Вход через Google. Realtime синхронизация команды.

### Этап 2 — Полный функционал (3-4 недели)
Все 5 магазинов. Сравнительная таблица + группировка по магазинам. Статусы позиций.

### Этап 3 — Полировка (2 недели)
Push-уведомления. Экспорт в PDF/Excel. Публикация в Google Play и App Store.

---

## Стоимость

| Сервис | Стоимость/мес |
|---|---|
| Groq API | $0 |
| Supabase | $0 |
| Итого | **$0** |

Разовые расходы при публикации: Google Play $25, App Store $99/год.
