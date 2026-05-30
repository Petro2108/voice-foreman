# План реализации — ZakazApp

**Стек:** Flutter + Supabase + Groq API (полностью бесплатный)

---

## Этап 1 — MVP (4-6 недель)

### 1.1 Настройка проекта
- [ ] Создать Flutter проект (`flutter create zakaz_app`)
- [ ] Зарегистрироваться на supabase.com, создать проект (регион EU Central)
- [ ] Установить Supabase CLI (`npm install -g supabase`)
- [ ] Подключить `supabase_flutter` в pubspec.yaml
- [ ] Зарегистрироваться на console.groq.com, получить API ключ
- [ ] Создать `.env` файл с ключами (добавить в .gitignore)

### 1.2 База данных (Supabase)
- [ ] Написать SQL миграции для таблиц: `teams`, `team_members`, `projects`, `items`, `prices`
- [ ] Настроить RLS политики (пользователь видит только данные своей команды)
- [ ] Применить миграции: `supabase db push`
- [ ] Включить Realtime для таблицы `items`

### 1.3 Аутентификация
- [ ] Настроить Google OAuth в Google Cloud Console
- [ ] Включить Google Provider в Supabase Dashboard → Auth
- [ ] Экран входа — кнопка "Войти через Google"
- [ ] После входа: создать команду или вступить по коду приглашения (6 символов)
- [ ] Сохранить профиль пользователя в Supabase

### 1.4 Проекты и списки
- [ ] Экран списка проектов (+ FAB создать новый)
- [ ] Экран позиций проекта — таблица: название, кол-во, ед., статус
- [ ] Ручное добавление/редактирование/удаление позиций
- [ ] Смена статуса ("нужно купить" / "куплено")
- [ ] Подписка на Realtime — `supabase.from('items').stream()`

### 1.5 Голосовой ввод
- [ ] Запрос разрешения на микрофон (пакет `permission_handler`)
- [ ] Экран записи голоса — анимация, кнопка стоп
- [ ] Загрузка аудиофайла в Supabase Storage (bucket: `audio`)
- [ ] Edge Function `transcribe`:
  - [ ] Скачать файл из Storage
  - [ ] POST в Groq Whisper (`whisper-large-v3`, `language: ru`)
  - [ ] Передать текст в `structure-list`
  - [ ] Удалить аудиофайл из Storage
- [ ] Edge Function `structure-list`:
  - [ ] POST в Groq Chat (`llama-3.1-70b-versatile`)
  - [ ] Распарсить JSON ответ
  - [ ] Сохранить позиции в таблицу `items`
- [ ] Экран предпросмотра позиций перед добавлением
- [ ] Кнопки: "Добавить всё" / "Редактировать" / "Повторить"

### 1.6 Цены — первый магазин (ОМА)
- [ ] Исследовать URL поиска и структуру HTML oma.by
- [ ] Edge Function `fetch-prices`:
  - [ ] Получить items проекта
  - [ ] Для каждой позиции — поиск на oma.by
  - [ ] Парсинг цены и URL через DOMParser (Deno)
  - [ ] Сохранить в таблицу `prices`
- [ ] Кнопка "Обновить цены" в приложении
- [ ] Индикатор загрузки (~30-60 сек)
- [ ] Таблица цен с результатами ОМА
- [ ] Отображение "нет в наличии" и даты обновления

---

## Этап 2 — Полный функционал (3-4 недели)

### 2.1 Остальные магазины
- [ ] Найти сайты KSK, Build, Шестой элемент (Гомель)
- [ ] Для каждого: исследовать поисковый URL и HTML структуру
- [ ] Написать парсеры в отдельных файлах: `parsers/oma.ts`, `parsers/materik.ts` и т.д.
- [ ] Параллельный запуск через `Promise.all()`
- [ ] Fallback для магазинов без сайта: ручной прайс-лист в настройках команды

### 2.2 Улучшенный экран цен
- [ ] Сравнительная таблица: строки — позиции, столбцы — магазины
- [ ] Зелёная подсветка минимальной цены в строке
- [ ] Экран "по магазинам": список магазинов → внутри позиции с ценами
- [ ] Итоговая сумма закупки в каждом магазине
- [ ] Кнопка "Скопировать список" (текст для мессенджера)

### 2.3 Командная работа
- [ ] Отображение имени кто добавил позицию
- [ ] Realtime — позиции коллег появляются мгновенно
- [ ] Уведомление внутри приложения при изменениях

---

## Этап 3 — Полировка (2 недели)

### 3.1 Экспорт
- [ ] Экспорт списка позиций в PDF (пакет `pdf`)
- [ ] Экспорт прайса в Excel — `xlsx` пакет
- [ ] Поделиться через системный Share (мессенджеры)

### 3.2 Push-уведомления
- [ ] Supabase + Firebase Cloud Messaging (FCM) или OneSignal (бесплатно)
- [ ] Уведомление: "Цены обновлены для проекта X"
- [ ] Уведомление: "Коллега добавил N позиций"

### 3.3 Публикация
- [ ] Подготовить иконки (1024x1024) и скриншоты
- [ ] Google Play Console — внутреннее тестирование → открытый релиз ($25 разово)
- [ ] App Store Connect — TestFlight → Review → релиз ($99/год)
- [ ] Supabase Logflare — мониторинг ошибок Edge Functions

---

## Структура файлов проекта

```
zakaz_app/
├── CLAUDE.md
├── .env                              # GROQ_API_KEY, SUPABASE_URL, SUPABASE_ANON_KEY
├── docs/
│   ├── research.md
│   ├── plan.md
│   └── superpowers/specs/
│       └── 2026-05-21-zakaz-app-design.md
│
├── supabase/
│   ├── config.toml
│   ├── migrations/
│   │   └── 001_initial_schema.sql
│   └── functions/
│       ├── transcribe/index.ts
│       ├── structure-list/index.ts
│       └── fetch-prices/
│           ├── index.ts
│           └── parsers/
│               ├── oma.ts
│               ├── materik.ts
│               ├── ksk.ts
│               ├── build.ts
│               └── shestoy_element.ts
│
└── lib/                              # Flutter приложение
    ├── main.dart
    ├── supabase_config.dart
    ├── models/
    │   ├── project.dart
    │   ├── item.dart
    │   └── price.dart
    ├── screens/
    │   ├── auth/
    │   │   └── login_screen.dart
    │   ├── projects/
    │   │   └── projects_screen.dart
    │   ├── items/
    │   │   └── items_screen.dart
    │   ├── recording/
    │   │   └── recording_screen.dart
    │   └── prices/
    │       ├── prices_table_screen.dart
    │       └── prices_by_store_screen.dart
    ├── services/
    │   ├── auth_service.dart
    │   ├── items_service.dart
    │   ├── recording_service.dart
    │   └── prices_service.dart
    └── widgets/
        ├── item_row.dart
        └── price_table.dart
```

---

## Критерии готовности MVP

- [ ] Вход через Google аккаунт работает на Android и iOS
- [ ] Создать проект, добавить позиции голосом
- [ ] Транскрипция русской строительной лексики работает
- [ ] Список синхронизируется между двумя телефонами в реальном времени
- [ ] Кнопка "Обновить цены" возвращает результаты из ОМА
- [ ] Работает на Android 10+ и iOS 14+
- [ ] Стоимость: $0/мес
