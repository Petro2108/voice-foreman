# Research — ZakazApp

## Транскрипция голоса

### Groq Whisper large-v3 (выбранный вариант — БЕСПЛАТНО)
- **Сайт:** console.groq.com
- **Модель:** `whisper-large-v3`
- **Русский язык:** отличное качество, параметр `language: "ru"`
- **Бесплатный лимит:** 7 200 сек/час, 28 800 сек/день (~480 мин/день)
- **Формат запроса:** multipart/form-data, файл до 25MB
- **Скорость:** очень быстро (~2-5 сек на минуту аудио)
- **Стриминг:** нет потокового API, но скорость достаточная для UX

**Пример запроса:**
```typescript
const formData = new FormData();
formData.append("file", audioBlob, "audio.webm");
formData.append("model", "whisper-large-v3");
formData.append("language", "ru");
formData.append("response_format", "json");

const response = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
  method: "POST",
  headers: { "Authorization": `Bearer ${GROQ_API_KEY}` },
  body: formData,
});
```

**UX без стриминга:** показываем анимацию "Обрабатываю..." (~3-5 сек), затем показываем полный текст.

### Альтернативы (отклонены)
- **Deepgram** — стриминг есть, но платный после $200 кредита
- **OpenAI Whisper** — аналогично Groq, но медленнее и дороже
- **Google Speech** — бесплатно 60 мин/мес — слишком мало

---

## Структурирование текста

### Groq Llama 3.1 70B (выбранный вариант — БЕСПЛАТНО)
- **Модель:** `llama-3.1-70b-versatile`
- **Бесплатный лимит:** 14 400 токенов/мин, 131 072 токенов контекст
- **Резервная модель:** `gemma2-9b-it` (быстрее, меньше токенов)

**Промпт для структурирования:**
```
Ты помощник строителя. Из текста ниже извлеки список строительных материалов 
или электрооборудования для закупки.

Верни ТОЛЬКО JSON массив, без пояснений:
[{"name": "название", "quantity": число, "unit": "единица измерения"}]

Правила:
- quantity всегда число (не строка)
- unit: "шт", "м", "м²", "м³", "кг", "мешок", "рулон", "упак", "л"
- Если количество не указано — quantity: 1
- Нормализуй названия: "цемент м400" → "Цемент М400"
- Если текст не содержит материалов — верни []

Текст: {text}
```

---

## Backend — Supabase (БЕСПЛАТНО)

### Бесплатный план (Free tier)
| Ресурс | Лимит |
|---|---|
| База данных PostgreSQL | 500 MB |
| Хранилище файлов | 1 GB |
| Передача данных | 2 GB/мес |
| Edge Functions | 500k вызовов/мес |
| Realtime подключения | 200 одновременно |
| Auth пользователи | 50 000 |

Для небольшой команды — более чем достаточно.

### Edge Functions (Deno + TypeScript)
- Среда выполнения: Deno (не Node.js)
- Импорты через URL или npm: (`import { serve } from "https://deno.land/std/http/server.ts"`)
- Переменные окружения через Supabase Dashboard → Settings → Edge Functions
- Регион: ближайший к Беларуси — `eu-central-1`

### Realtime
- Работает через PostgreSQL Replication
- Клиент подписывается на изменения таблицы: `supabase.from('items').on('INSERT', callback).subscribe()`
- Мгновенная синхронизация между всеми участниками команды

### Auth — Google Sign-In
- Настройка через Google Cloud Console (OAuth 2.0)
- Supabase Dashboard → Auth → Providers → Google
- Пользователь нажимает "Войти через Google" — никаких паролей и SMS

### Storage
- Bucket `audio` — временное хранение аудио до обработки
- RLS (Row Level Security) — каждый видит только файлы своей команды
- Удаление файла после транскрипции

---

## Мобильное приложение — Flutter

### Ключевые пакеты
```yaml
dependencies:
  supabase_flutter: ^2.x         # Supabase SDK (auth, db, storage, functions)
  record: ^5.x                   # запись аудио (Android + iOS)
  permission_handler: ^11.x      # разрешение на микрофон
  google_sign_in: ^6.x           # вход через Google
  flutter_dotenv: ^5.x           # переменные окружения
```

### Запись аудио
- Формат: `webm` (Android) / `m4a` (iOS) — оба поддерживает Groq Whisper
- Частота: 16kHz достаточно для речи
- Сохраняем локально → загружаем в Supabase Storage → вызываем Edge Function

---

## Парсинг магазинов

### Инструменты в Deno Edge Functions
```typescript
import { DOMParser } from "https://deno.land/x/deno_dom/deno-dom-wasm.ts";

const response = await fetch("https://oma.by/search?q=цемент");
const html = await response.text();
const doc = new DOMParser().parseFromString(html, "text/html");
const prices = doc.querySelectorAll(".product-price");
```

### Стратегия поиска
1. Берём название позиции из списка (например "Цемент М400")
2. Формируем поисковый запрос к сайту магазина
3. Парсим страницу результатов поиска
4. Берём первый подходящий результат с ценой

### Магазины Гомеля

#### ОМА (oma.by)
- Крупнейшая сеть стройматериалов в Беларуси
- Онлайн-каталог с ценами, фильтр по городу
- **Статус:** нужно исследовать структуру поискового URL и HTML

#### Материк (materik.by)
- Электроника и товары для дома
- **Статус:** нужно исследовать

#### KSK, Build, Шестой элемент
- Специализированные магазины электрики в Гомеле
- **Статус:** нужно найти сайты и проверить наличие онлайн-каталога

> Если у магазина нет онлайн-каталога — реализуем ручной ввод прайс-листа в настройках команды.

---

## Оценка стоимости

| Сервис | Использование | Стоимость |
|---|---|---|
| Groq API | любое (в рамках лимитов) | **$0** |
| Supabase | небольшая команда | **$0** |
| Flutter | разработка | **$0** |
| Google Play Developer | публикация Android | $25 разово |
| Apple Developer | публикация iOS | $99/год |
| **Итого (работа)** | | **$0/мес** |

Единственные расходы — сборы сторов при публикации.
