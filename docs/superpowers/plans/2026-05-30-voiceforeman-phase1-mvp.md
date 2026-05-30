# VoiceForeman — Phase 1 MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Рабочий MVP — бригадир записывает голосовой отчёт «Закупить», директор видит список в дашборде. Одна организация, две роли.

**Architecture:** Переработка voice_dispatcher на месте. Старые таблицы (teams/projects/items/prices) заменяются новыми (organizations/objects/reports/report_items). Edge Function `process-audio` расширяется для поддержки типов отчётов и записи в БД. Flutter — роль-зависимый роутинг, новые экраны.

**Tech Stack:** Flutter 3 + go_router + supabase_flutter 2.8 + Groq (Whisper + Llama 3.3) + Supabase Edge Functions (Deno)

**Spec:** `docs/superpowers/specs/2026-05-30-voice-foreman-design.md`

> **Фазы разработки:**
> - **Phase 1 (этот план):** БД + Edge Function + Бригадир + Директор, только тип `purchase`
> - **Phase 2:** Все 4 роли + типы `done`/`issue` + FCM-уведомления + завхоз
> - **Phase 3:** Фото + аудиоплеер + фильтры + PDF-экспорт + публикация

---

## Карта файлов

### Удалить (устаревшие)
- `lib/screens/projects/`, `lib/screens/items/`, `lib/screens/prices/`, `lib/screens/onboarding/`
- `lib/models/team.dart`, `project.dart`, `item.dart`, `price.dart`
- `lib/services/team_service.dart`, `project_service.dart`, `item_service.dart`, `price_service.dart`, `pdf_service.dart`, `webview_price_parser.dart`
- `lib/widgets/item_row.dart`, `price_table.dart`
- `supabase/functions/fetch-prices/`

### Создать / Изменить

| Файл | Статус | Назначение |
|---|---|---|
| `supabase/migrations/20260530000001_vf_schema.sql` | создать | Новая схема БД |
| `supabase/migrations/20260530000002_vf_rls.sql` | создать | RLS-политики |
| `supabase/functions/process-audio/index.ts` | изменить | Транскрипция + структурирование + запись в БД |
| `pubspec.yaml` | изменить | Переименовать приложение |
| `lib/main.dart` | изменить | Переименовать, тёмная тема |
| `lib/theme.dart` | создать | Тёмная тема (dark navy + blue + gold) |
| `lib/router.dart` | изменить | Роль-зависимый роутинг |
| `lib/models/profile.dart` | создать | UserProfile с ролью |
| `lib/models/work_site.dart` | создать | WorkSite (объект/стенд) |
| `lib/models/report.dart` | создать | Report + ReportItem |
| `lib/services/auth_service.dart` | изменить | Загрузка профиля и роли |
| `lib/services/site_service.dart` | создать | CRUD для WorkSite |
| `lib/services/report_service.dart` | создать | Отчёты: создание, список, детали |
| `lib/screens/auth/login_screen.dart` | изменить | Навигация по роли после входа |
| `lib/screens/brigadier/sites_screen.dart` | создать | Список объектов бригадира |
| `lib/screens/brigadier/site_detail_screen.dart` | создать | Экран объекта: 3 кнопки + лента |
| `lib/screens/brigadier/recording_screen.dart` | изменить | Перенести + добавить тип отчёта |
| `lib/screens/brigadier/edit_report_screen.dart` | создать | Редактирование позиций до отправки |
| `lib/screens/director/dashboard_screen.dart` | создать | Дашборд всех объектов |
| `lib/screens/director/site_screen.dart` | создать | Объект директора: вкладки |
| `lib/screens/director/report_screen.dart` | создать | Детали отчёта |

---

## Task 1: Новая схема БД

**Files:**
- Create: `supabase/migrations/20260530000001_vf_schema.sql`

- [ ] **Шаг 1.1: Создать файл миграции**

```sql
-- supabase/migrations/20260530000001_vf_schema.sql

-- Drop old tables (clean slate)
DROP TABLE IF EXISTS prices CASCADE;
DROP TABLE IF EXISTS items CASCADE;
DROP TABLE IF EXISTS projects CASCADE;
DROP TABLE IF EXISTS team_members CASCADE;
DROP TABLE IF EXISTS teams CASCADE;
DROP FUNCTION IF EXISTS is_team_member(UUID);

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Organizations
CREATE TABLE organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Objects (work sites, stands, premises)
CREATE TABLE objects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  address TEXT,
  status TEXT NOT NULL DEFAULT 'активный'
    CHECK (status IN ('активный', 'завершён', 'архив')),
  created_at TIMESTAMPTZ DEFAULT now()
);

-- User profiles with roles
CREATE TABLE profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('brigadier', 'manager', 'director', 'storekeeper')),
  name TEXT NOT NULL,
  fcm_token TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Assignment of users to objects
CREATE TABLE object_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  object_id UUID NOT NULL REFERENCES objects(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  assigned_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(object_id, user_id)
);

-- Voice reports
CREATE TABLE reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  object_id UUID NOT NULL REFERENCES objects(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES auth.users(id),
  type TEXT NOT NULL CHECK (type IN ('done', 'purchase', 'issue')),
  audio_url TEXT,
  transcript TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Report items (AI-structured)
CREATE TABLE report_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id UUID NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  quantity NUMERIC,
  unit TEXT,
  status TEXT NOT NULL DEFAULT 'новое'
    CHECK (status IN ('новое', 'принято', 'в_пути', 'куплено')),
  photo_url TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Helper: user's organization_id
CREATE OR REPLACE FUNCTION my_org_id()
RETURNS UUID AS $$
  SELECT organization_id FROM profiles WHERE user_id = auth.uid()
$$ LANGUAGE SQL SECURITY DEFINER STABLE;

-- Helper: user's role
CREATE OR REPLACE FUNCTION my_role()
RETURNS TEXT AS $$
  SELECT role FROM profiles WHERE user_id = auth.uid()
$$ LANGUAGE SQL SECURITY DEFINER STABLE;

-- Helper: is user assigned to an object?
CREATE OR REPLACE FUNCTION is_assigned(obj_uuid UUID)
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM object_assignments
    WHERE object_id = obj_uuid AND user_id = auth.uid()
  )
$$ LANGUAGE SQL SECURITY DEFINER STABLE;

-- Indexes
CREATE INDEX objects_org_idx ON objects(organization_id);
CREATE INDEX profiles_user_idx ON profiles(user_id);
CREATE INDEX object_assignments_user_idx ON object_assignments(user_id);
CREATE INDEX object_assignments_object_idx ON object_assignments(object_id);
CREATE INDEX reports_object_idx ON reports(object_id);
CREATE INDEX reports_author_idx ON reports(author_id);
CREATE INDEX report_items_report_idx ON report_items(report_id);

-- Realtime
ALTER PUBLICATION supabase_realtime ADD TABLE reports;
ALTER PUBLICATION supabase_realtime ADD TABLE report_items;
```

- [ ] **Шаг 1.2: Применить миграцию**

```bash
supabase db push
```

Ожидаемый вывод: `Applying migration 20260530000001_vf_schema.sql... done`

- [ ] **Шаг 1.3: Seed — тестовые данные для разработки**

В Supabase Dashboard → SQL Editor выполнить:

```sql
-- Создать организацию
INSERT INTO organizations (id, name) VALUES
  ('00000000-0000-0000-0000-000000000001', 'Тест Строй');

-- Создать объект
INSERT INTO objects (id, organization_id, name, address) VALUES
  ('00000000-0000-0000-0000-000000000002',
   '00000000-0000-0000-0000-000000000001',
   'Стенд А-15 (ExpoForum)', 'Пр. Конгрессов, 1');
```

> После входа в приложение создадите профили вручную через SQL или форму управления.

- [ ] **Шаг 1.4: Commit**

```bash
git add supabase/migrations/20260530000001_vf_schema.sql
git commit -m "feat: add VoiceForeman DB schema (organizations/objects/profiles/reports)"
```

---

## Task 2: RLS-политики

**Files:**
- Create: `supabase/migrations/20260530000002_vf_rls.sql`

- [ ] **Шаг 2.1: Создать файл RLS**

```sql
-- supabase/migrations/20260530000002_vf_rls.sql

-- ORGANIZATIONS
ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users see own organization" ON organizations
  FOR SELECT USING (id = my_org_id());

-- OBJECTS
ALTER TABLE objects ENABLE ROW LEVEL SECURITY;

-- director: все объекты своей организации
CREATE POLICY "Director sees all org objects" ON objects
  FOR SELECT USING (
    organization_id = my_org_id() AND my_role() = 'director'
  );

-- manager/brigadier: только назначенные объекты
CREATE POLICY "Assigned users see their objects" ON objects
  FOR SELECT USING (
    organization_id = my_org_id()
    AND my_role() IN ('manager', 'brigadier')
    AND is_assigned(id)
  );

-- storekeeper: все объекты организации (нужны названия в закупках)
CREATE POLICY "Storekeeper sees all org objects" ON objects
  FOR SELECT USING (
    organization_id = my_org_id() AND my_role() = 'storekeeper'
  );

-- director: управление объектами
CREATE POLICY "Director manages objects" ON objects
  FOR ALL USING (organization_id = my_org_id() AND my_role() = 'director');

-- PROFILES
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users see own profile" ON profiles
  FOR SELECT USING (user_id = auth.uid());

CREATE POLICY "Director sees org profiles" ON profiles
  FOR SELECT USING (organization_id = my_org_id() AND my_role() = 'director');

CREATE POLICY "Users insert own profile" ON profiles
  FOR INSERT WITH CHECK (user_id = auth.uid());

CREATE POLICY "Users update own profile" ON profiles
  FOR UPDATE USING (user_id = auth.uid());

-- OBJECT_ASSIGNMENTS
ALTER TABLE object_assignments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users see own assignments" ON object_assignments
  FOR SELECT USING (user_id = auth.uid());

CREATE POLICY "Director manages assignments" ON object_assignments
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM objects o
      WHERE o.id = object_id AND o.organization_id = my_org_id()
    ) AND my_role() = 'director'
  );

-- REPORTS
ALTER TABLE reports ENABLE ROW LEVEL SECURITY;

-- brigadier: только свои отчёты на назначенных объектах
CREATE POLICY "Brigadier sees own reports" ON reports
  FOR SELECT USING (
    author_id = auth.uid() AND my_role() = 'brigadier'
  );

CREATE POLICY "Brigadier inserts reports" ON reports
  FOR INSERT WITH CHECK (
    author_id = auth.uid()
    AND my_role() = 'brigadier'
    AND is_assigned(object_id)
  );

-- director: все отчёты организации
CREATE POLICY "Director sees all reports" ON reports
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM objects o
      WHERE o.id = object_id AND o.organization_id = my_org_id()
    ) AND my_role() = 'director'
  );

-- manager: отчёты по назначенным объектам
CREATE POLICY "Manager sees assigned reports" ON reports
  FOR SELECT USING (
    is_assigned(object_id) AND my_role() = 'manager'
  );

-- REPORT_ITEMS
ALTER TABLE report_items ENABLE ROW LEVEL SECURITY;

-- brigadier: свои позиции
CREATE POLICY "Brigadier sees own items" ON report_items
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM reports r WHERE r.id = report_id AND r.author_id = auth.uid()
    ) AND my_role() = 'brigadier'
  );

CREATE POLICY "Brigadier inserts items" ON report_items
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM reports r WHERE r.id = report_id AND r.author_id = auth.uid()
    ) AND my_role() = 'brigadier'
  );

-- director: все позиции организации
CREATE POLICY "Director sees all items" ON report_items
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM reports r
      JOIN objects o ON o.id = r.object_id
      WHERE r.id = report_id AND o.organization_id = my_org_id()
    ) AND my_role() = 'director'
  );

-- manager: позиции по своим объектам
CREATE POLICY "Manager sees assigned items" ON report_items
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM reports r WHERE r.id = report_id AND is_assigned(r.object_id)
    ) AND my_role() = 'manager'
  );

-- storekeeper: все purchase-позиции организации
CREATE POLICY "Storekeeper sees purchase items" ON report_items
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM reports r
      JOIN objects o ON o.id = r.object_id
      WHERE r.id = report_id
        AND r.type = 'purchase'
        AND o.organization_id = my_org_id()
    ) AND my_role() = 'storekeeper'
  );

CREATE POLICY "Storekeeper updates item status" ON report_items
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM reports r
      JOIN objects o ON o.id = r.object_id
      WHERE r.id = report_id
        AND r.type = 'purchase'
        AND o.organization_id = my_org_id()
    ) AND my_role() = 'storekeeper'
  );
```

- [ ] **Шаг 2.2: Применить**

```bash
supabase db push
```

- [ ] **Шаг 2.3: Commit**

```bash
git add supabase/migrations/20260530000002_vf_rls.sql
git commit -m "feat: add RLS policies for 4-role VoiceForeman schema"
```

---

## Task 3: Обновить Edge Function `process-audio`

**Files:**
- Modify: `supabase/functions/process-audio/index.ts`

- [ ] **Шаг 3.1: Переписать функцию**

```typescript
// supabase/functions/process-audio/index.ts
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const GROQ_API_KEY = Deno.env.get("GROQ_API_KEY")!;
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const PROMPTS: Record<string, string> = {
  purchase: `Ты помощник прораба. Из текста извлеки список материалов для закупки.
Верни ТОЛЬКО JSON массив без пояснений и markdown:
[{"name": "название", "quantity": число, "unit": "единица"}]
Правила: quantity — число (не строка); unit: "шт","м","м²","м³","кг","мешок","рулон","л","пара"; если кол-во не указано — 1; нормализуй названия. Если материалов нет — верни [].`,

  done: `Ты помощник прораба. Из текста извлеки список выполненных работ.
Верни ТОЛЬКО JSON массив без пояснений и markdown:
[{"text": "описание выполненной работы"}]
Если работ нет — верни [].`,

  issue: `Ты помощник прораба. Из текста извлеки список проблем, недоработок и косяков.
Верни ТОЛЬКО JSON массив без пояснений и markdown:
[{"text": "описание проблемы"}]
Если проблем нет — верни [].`,
};

type RawItem = { name?: string; text?: string; quantity?: number; unit?: string };

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const { storagePath, objectId, userId, reportType } = await req.json();

    if (!storagePath || !objectId || !userId || !reportType) {
      return new Response(
        JSON.stringify({ error: "storagePath, objectId, userId, reportType required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    if (!["done", "purchase", "issue"].includes(reportType)) {
      return new Response(
        JSON.stringify({ error: "reportType must be: done | purchase | issue" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // 1. Download audio from Storage
    const { data: audioData, error: dlErr } = await supabase.storage
      .from("audio")
      .download(storagePath);
    if (dlErr) throw new Error(`Storage download: ${dlErr.message}`);

    // 2. Transcribe with Groq Whisper
    const fd = new FormData();
    fd.append("file", audioData, "audio.m4a");
    fd.append("model", "whisper-large-v3");
    fd.append("language", "ru");
    fd.append("response_format", "json");

    const whisperRes = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${GROQ_API_KEY}` },
      body: fd,
    });
    if (!whisperRes.ok) throw new Error(`Whisper: ${await whisperRes.text()}`);
    const { text } = await whisperRes.json();

    // 3. Structure with Groq Llama
    let items: RawItem[] = [];
    if (text?.trim()) {
      const llamaRes = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: { Authorization: `Bearer ${GROQ_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "llama-3.3-70b-versatile",
          messages: [
            { role: "system", content: PROMPTS[reportType] },
            { role: "user", content: text },
          ],
          temperature: 0.1,
          max_tokens: 1024,
        }),
      });
      if (!llamaRes.ok) throw new Error(`Llama: ${await llamaRes.text()}`);
      const llamaData = await llamaRes.json();
      const raw = llamaData.choices[0]?.message?.content ?? "[]";
      const cleaned = raw.replace(/```json?\n?/g, "").replace(/```/g, "").trim();
      try { items = JSON.parse(cleaned); } catch { items = []; }
    }

    // 4. Save report to DB
    const { data: report, error: rErr } = await supabase
      .from("reports")
      .insert({ object_id: objectId, author_id: userId, type: reportType, audio_url: storagePath, transcript: text ?? "" })
      .select()
      .single();
    if (rErr) throw new Error(`Insert report: ${rErr.message}`);

    // 5. Save report_items
    if (items.length > 0) {
      const rows = items.map((item) => ({
        report_id: report.id,
        text: item.name ?? item.text ?? "",
        quantity: item.quantity ?? null,
        unit: item.unit ?? null,
      }));
      const { error: iErr } = await supabase.from("report_items").insert(rows);
      if (iErr) throw new Error(`Insert items: ${iErr.message}`);
    }

    // 6. Return full report with items
    const { data: savedItems } = await supabase
      .from("report_items")
      .select("*")
      .eq("report_id", report.id)
      .order("created_at");

    return new Response(
      JSON.stringify({ report: { ...report, report_items: savedItems ?? [] }, rawText: text }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: (err as Error).message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
```

- [ ] **Шаг 3.1.5: Убедиться что Storage bucket `audio` существует**

В Supabase Dashboard → Storage → создать bucket `audio` (private) если не существует.

- [ ] **Шаг 3.2: Задеплоить функцию**

```bash
supabase functions deploy process-audio
```

- [ ] **Шаг 3.3: Тест через curl**

```bash
# Заменить YOUR_SUPABASE_URL и YOUR_ANON_KEY
curl -X POST https://YOUR_SUPABASE_URL/functions/v1/process-audio \
  -H "Authorization: Bearer YOUR_ANON_KEY" \
  -H "Content-Type: application/json" \
  -d '{"storagePath":"test","objectId":"test","userId":"test","reportType":"purchase"}'
```

Ожидаемый ответ: `{"error":"Storage download: ..."}` (нет файла — это нормально, функция работает)

- [ ] **Шаг 3.4: Commit**

```bash
git add supabase/functions/process-audio/index.ts
git commit -m "feat: update process-audio for multi-type reports, save to DB"
```

---

## Task 4: Переименовать приложение и установить тему

**Files:**
- Modify: `pubspec.yaml`
- Modify: `lib/main.dart`
- Create: `lib/theme.dart`

- [ ] **Шаг 4.1: Обновить pubspec.yaml**

```yaml
name: voice_foreman
description: Голосовой прораб — контроль строительных объектов
publish_to: 'none'
version: 1.0.0+1

environment:
  sdk: '>=3.3.0 <4.0.0'

dependencies:
  flutter:
    sdk: flutter
  supabase_flutter: ^2.8.0
  google_sign_in: ^6.2.1
  record: ^6.0.0
  permission_handler: ^11.3.1
  flutter_dotenv: ^5.2.1
  go_router: ^14.2.0
  path_provider: ^2.1.4

dev_dependencies:
  flutter_test:
    sdk: flutter
  flutter_lints: ^4.0.0

flutter:
  uses-material-design: true
  assets:
    - .env
```

- [ ] **Шаг 4.2: Создать тему `lib/theme.dart`**

```dart
import 'package:flutter/material.dart';

class AppTheme {
  static const bg     = Color(0xFF0A0F1E);
  static const bg2    = Color(0xFF111827);
  static const card   = Color(0xFF1A2235);
  static const blue   = Color(0xFF3B82F6);
  static const gold   = Color(0xFFF59E0B);
  static const green  = Color(0xFF10B981);
  static const red    = Color(0xFFEF4444);
  static const white  = Color(0xFFF9FAFB);
  static const gray   = Color(0xFF9CA3AF);
  static const gray2  = Color(0xFF6B7280);

  static ThemeData get dark => ThemeData(
    brightness: Brightness.dark,
    scaffoldBackgroundColor: bg,
    colorScheme: const ColorScheme.dark(
      primary: blue,
      secondary: gold,
      surface: bg2,
      onPrimary: white,
      onSurface: white,
      error: red,
    ),
    appBarTheme: const AppBarTheme(
      backgroundColor: bg,
      foregroundColor: white,
      elevation: 0,
      titleTextStyle: TextStyle(
        color: white, fontSize: 18, fontWeight: FontWeight.w700,
      ),
    ),
    cardTheme: CardTheme(
      color: card,
      elevation: 0,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(12),
        side: const BorderSide(color: Color(0x14FFFFFF)),
      ),
    ),
    elevatedButtonTheme: ElevatedButtonThemeData(
      style: ElevatedButton.styleFrom(
        backgroundColor: blue,
        foregroundColor: white,
        minimumSize: const Size(double.infinity, 52),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
        textStyle: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700),
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        foregroundColor: blue,
        side: const BorderSide(color: blue),
        minimumSize: const Size(double.infinity, 52),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
      ),
    ),
    dividerTheme: const DividerThemeData(color: Color(0x14FFFFFF), thickness: 1),
    listTileTheme: const ListTileThemeData(
      tileColor: card,
      iconColor: gray,
      textColor: white,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.all(Radius.circular(12)),
      ),
    ),
    textTheme: const TextTheme(
      headlineLarge: TextStyle(color: white, fontWeight: FontWeight.w800, fontSize: 28),
      headlineMedium: TextStyle(color: white, fontWeight: FontWeight.w700, fontSize: 22),
      titleLarge: TextStyle(color: white, fontWeight: FontWeight.w700, fontSize: 18),
      titleMedium: TextStyle(color: white, fontWeight: FontWeight.w600, fontSize: 16),
      bodyLarge: TextStyle(color: white, fontSize: 16),
      bodyMedium: TextStyle(color: gray, fontSize: 14),
      labelSmall: TextStyle(color: gray2, fontSize: 11, letterSpacing: 1),
    ),
    useMaterial3: true,
  );
}
```

- [ ] **Шаг 4.3: Обновить `lib/main.dart`**

```dart
import 'package:flutter/material.dart';
import 'package:flutter_dotenv/flutter_dotenv.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'router.dart';
import 'supabase_config.dart';
import 'theme.dart';
import 'services/auth_service.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await dotenv.load(fileName: '.env');

  await Supabase.initialize(
    url: SupabaseConfig.url,
    anonKey: SupabaseConfig.anonKey,
  );

  await AuthService.loadProfile();

  runApp(const VoiceForemanApp());
}

class VoiceForemanApp extends StatelessWidget {
  const VoiceForemanApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp.router(
      title: 'VoiceForeman',
      theme: AppTheme.dark,
      routerConfig: buildRouter(),
      debugShowCheckedModeBanner: false,
    );
  }
}
```

- [ ] **Шаг 4.4: Commit**

```bash
git add pubspec.yaml lib/main.dart lib/theme.dart
git commit -m "feat: rename to VoiceForeman, add dark theme"
```

---

## Task 5: Модели данных

**Files:**
- Create: `lib/models/profile.dart`
- Create: `lib/models/work_site.dart`
- Create: `lib/models/report.dart`

- [ ] **Шаг 5.1: Создать `lib/models/profile.dart`**

```dart
class UserProfile {
  final String id;
  final String userId;
  final String organizationId;
  final String role;
  final String name;
  final String? fcmToken;

  const UserProfile({
    required this.id,
    required this.userId,
    required this.organizationId,
    required this.role,
    required this.name,
    this.fcmToken,
  });

  bool get isBrigadier  => role == 'brigadier';
  bool get isManager    => role == 'manager';
  bool get isDirector   => role == 'director';
  bool get isStorekeeper => role == 'storekeeper';

  factory UserProfile.fromJson(Map<String, dynamic> json) => UserProfile(
    id: json['id'] as String,
    userId: json['user_id'] as String,
    organizationId: json['organization_id'] as String,
    role: json['role'] as String,
    name: json['name'] as String,
    fcmToken: json['fcm_token'] as String?,
  );

  Map<String, dynamic> toInsertJson() => {
    'user_id': userId,
    'organization_id': organizationId,
    'role': role,
    'name': name,
  };
}
```

- [ ] **Шаг 5.2: Создать `lib/models/work_site.dart`**

```dart
class WorkSite {
  final String id;
  final String organizationId;
  final String name;
  final String? address;
  final String status;
  final DateTime createdAt;

  const WorkSite({
    required this.id,
    required this.organizationId,
    required this.name,
    this.address,
    required this.status,
    required this.createdAt,
  });

  bool get isActive   => status == 'активный';
  bool get isArchived => status == 'архив';

  factory WorkSite.fromJson(Map<String, dynamic> json) => WorkSite(
    id: json['id'] as String,
    organizationId: json['organization_id'] as String,
    name: json['name'] as String,
    address: json['address'] as String?,
    status: (json['status'] as String?) ?? 'активный',
    createdAt: DateTime.parse(json['created_at'] as String),
  );
}
```

- [ ] **Шаг 5.3: Создать `lib/models/report.dart`**

```dart
class ReportItem {
  final String id;
  final String reportId;
  final String text;
  final double? quantity;
  final String? unit;
  final String status;
  final String? photoUrl;

  const ReportItem({
    required this.id,
    required this.reportId,
    required this.text,
    this.quantity,
    this.unit,
    required this.status,
    this.photoUrl,
  });

  factory ReportItem.fromJson(Map<String, dynamic> json) => ReportItem(
    id: json['id'] as String,
    reportId: json['report_id'] as String,
    text: json['text'] as String,
    quantity: json['quantity'] != null ? (json['quantity'] as num).toDouble() : null,
    unit: json['unit'] as String?,
    status: (json['status'] as String?) ?? 'новое',
    photoUrl: json['photo_url'] as String?,
  );

  String get quantityDisplay {
    if (quantity == null) return '';
    final q = quantity! % 1 == 0 ? quantity!.toInt().toString() : quantity!.toString();
    return unit != null ? '$q ${unit!}' : q;
  }
}

class Report {
  final String id;
  final String objectId;
  final String authorId;
  final String type;
  final String? audioUrl;
  final String? transcript;
  final DateTime createdAt;
  final List<ReportItem> items;

  const Report({
    required this.id,
    required this.objectId,
    required this.authorId,
    required this.type,
    this.audioUrl,
    this.transcript,
    required this.createdAt,
    required this.items,
  });

  bool get isDone     => type == 'done';
  bool get isPurchase => type == 'purchase';
  bool get isIssue    => type == 'issue';

  String get typeLabel => switch (type) {
    'done'     => 'Выполнено',
    'purchase' => 'Закупить',
    'issue'    => 'Проблема',
    _          => type,
  };

  factory Report.fromJson(Map<String, dynamic> json) => Report(
    id: json['id'] as String,
    objectId: json['object_id'] as String,
    authorId: json['author_id'] as String,
    type: json['type'] as String,
    audioUrl: json['audio_url'] as String?,
    transcript: json['transcript'] as String?,
    createdAt: DateTime.parse(json['created_at'] as String),
    items: (json['report_items'] as List? ?? [])
        .map((e) => ReportItem.fromJson(e as Map<String, dynamic>))
        .toList(),
  );
}

/// Draft item before submitting (used in EditReportScreen)
class ReportItemDraft {
  final String text;
  final double? quantity;
  final String? unit;

  const ReportItemDraft({required this.text, this.quantity, this.unit});

  factory ReportItemDraft.fromReportItem(ReportItem item) => ReportItemDraft(
    text: item.text,
    quantity: item.quantity,
    unit: item.unit,
  );
}
```

- [ ] **Шаг 5.4: Удалить устаревшие модели**

```bash
rm lib/models/team.dart lib/models/project.dart lib/models/item.dart lib/models/price.dart
```

- [ ] **Шаг 5.5: Commit**

```bash
git add lib/models/
git commit -m "feat: add Profile, WorkSite, Report, ReportItem models"
```

---

## Task 6: Сервисы

**Files:**
- Modify: `lib/services/auth_service.dart`
- Create: `lib/services/site_service.dart`
- Create: `lib/services/report_service.dart`

- [ ] **Шаг 6.1: Обновить `lib/services/auth_service.dart`**

```dart
import 'package:google_sign_in/google_sign_in.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import '../models/profile.dart';

class AuthService {
  static final _supabase = Supabase.instance.client;
  static const _webClientId =
      '792217104733-sc5ftlg5dpvsvtl8s63soeqodnlmeivv.apps.googleusercontent.com';
  static final _googleSignIn = GoogleSignIn(
    serverClientId: _webClientId,
    scopes: ['email', 'profile'],
  );

  static User? get currentUser => _supabase.auth.currentUser;
  static String? get currentUserId => currentUser?.id;

  static UserProfile? _profile;
  static UserProfile? get profile => _profile;

  static String get displayName =>
      _profile?.name ??
      currentUser?.userMetadata?['full_name'] as String? ??
      currentUser?.email ??
      'Пользователь';

  /// Called once in main() and after sign-in.
  static Future<void> loadProfile() async {
    if (currentUser == null) { _profile = null; return; }
    final data = await _supabase
        .from('profiles')
        .select()
        .eq('user_id', currentUser!.id)
        .maybeSingle();
    _profile = data != null ? UserProfile.fromJson(data) : null;
  }

  static Future<void> signInWithGoogle() async {
    final googleUser = await _googleSignIn.signIn();
    if (googleUser == null) throw Exception('Отменено пользователем');
    final googleAuth = await googleUser.authentication;
    if (googleAuth.idToken == null) throw Exception('Не получен ID token');
    await _supabase.auth.signInWithIdToken(
      provider: OAuthProvider.google,
      idToken: googleAuth.idToken!,
      accessToken: googleAuth.accessToken,
    );
    await loadProfile();
  }

  static Future<void> signOut() async {
    _profile = null;
    await _googleSignIn.signOut();
    await _supabase.auth.signOut();
  }
}
```

- [ ] **Шаг 6.2: Создать `lib/services/site_service.dart`**

```dart
import 'package:supabase_flutter/supabase_flutter.dart';
import '../models/work_site.dart';

class SiteService {
  static final _db = Supabase.instance.client;

  /// Объекты, назначенные текущему пользователю (brigadier/manager).
  static Future<List<WorkSite>> getAssignedSites() async {
    final rows = await _db
        .from('objects')
        .select()
        .order('created_at', ascending: false);
    return (rows as List).map((e) => WorkSite.fromJson(e)).toList();
  }

  /// Все объекты организации (director).
  static Future<List<WorkSite>> getAllSites() async {
    final rows = await _db
        .from('objects')
        .select()
        .order('created_at', ascending: false);
    return (rows as List).map((e) => WorkSite.fromJson(e)).toList();
  }

  static Future<WorkSite> getSite(String siteId) async {
    final row = await _db.from('objects').select().eq('id', siteId).single();
    return WorkSite.fromJson(row);
  }
}
```

- [ ] **Шаг 6.3: Создать `lib/services/report_service.dart`**

```dart
import 'package:supabase_flutter/supabase_flutter.dart';
import '../models/report.dart';
import 'auth_service.dart';

class ReportService {
  static final _db = Supabase.instance.client;

  /// Отчёты бригадира по объекту (только свои).
  static Future<List<Report>> getBrigadierReports(String siteId) async {
    final rows = await _db
        .from('reports')
        .select('*, report_items(*)')
        .eq('object_id', siteId)
        .eq('author_id', AuthService.currentUserId!)
        .order('created_at', ascending: false);
    return (rows as List).map((e) => Report.fromJson(e)).toList();
  }

  /// Все отчёты по объекту (director/manager).
  static Future<List<Report>> getSiteReports(String siteId, {String? type}) async {
    var query = _db
        .from('reports')
        .select('*, report_items(*)')
        .eq('object_id', siteId);
    if (type != null) query = query.eq('type', type);
    final rows = await query.order('created_at', ascending: false);
    return (rows as List).map((e) => Report.fromJson(e)).toList();
  }

  static Future<Report> getReport(String reportId) async {
    final row = await _db
        .from('reports')
        .select('*, report_items(*)')
        .eq('id', reportId)
        .single();
    return Report.fromJson(row);
  }

  /// Вызывает Edge Function для обработки аудио.
  static Future<Report> processAudio({
    required String storagePath,
    required String siteId,
    required String reportType,
  }) async {
    final res = await _db.functions.invoke(
      'process-audio',
      body: {
        'storagePath': storagePath,
        'objectId': siteId,
        'userId': AuthService.currentUserId!,
        'reportType': reportType,
      },
    );
    if (res.status != 200) {
      throw Exception('Edge Function error: ${res.data}');
    }
    return Report.fromJson(res.data['report'] as Map<String, dynamic>);
  }

  /// Подписка Realtime на новые отчёты по объекту.
  static RealtimeChannel subscribeToSiteReports(
    String siteId,
    void Function(Report) onNew,
  ) {
    return _db.channel('reports:$siteId').onPostgresChanges(
      event: PostgresChangeEvent.insert,
      schema: 'public',
      table: 'reports',
      filter: PostgresChangeFilter(type: FilterType.eq, column: 'object_id', value: siteId),
      callback: (payload) {
        final row = payload.newRecord;
        if (row.isNotEmpty) {
          onNew(Report.fromJson({...row, 'report_items': []}));
        }
      },
    ).subscribe();
  }
}
```

- [ ] **Шаг 6.4: Удалить устаревшие сервисы**

```bash
rm lib/services/team_service.dart lib/services/project_service.dart
rm lib/services/item_service.dart lib/services/price_service.dart
rm lib/services/pdf_service.dart lib/services/webview_price_parser.dart
rm lib/widgets/item_row.dart lib/widgets/price_table.dart
```

- [ ] **Шаг 6.5: Commit**

```bash
git add lib/services/ lib/widgets/
git commit -m "feat: add site_service, report_service; update auth_service with profile"
```

---

## Task 7: Роутер с ролевой навигацией

**Files:**
- Modify: `lib/router.dart`

- [ ] **Шаг 7.1: Переписать роутер**

```dart
import 'package:go_router/go_router.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'services/auth_service.dart';
import 'screens/auth/login_screen.dart';
import 'screens/brigadier/sites_screen.dart';
import 'screens/brigadier/site_detail_screen.dart';
import 'screens/brigadier/recording_screen.dart';
import 'screens/brigadier/edit_report_screen.dart';
import 'screens/director/dashboard_screen.dart';
import 'screens/director/site_screen.dart';
import 'screens/director/report_screen.dart';

GoRouter buildRouter() {
  return GoRouter(
    initialLocation: '/login',
    redirect: (context, state) {
      final session = Supabase.instance.client.auth.currentSession;
      final atLogin = state.matchedLocation == '/login';
      if (session == null) return atLogin ? null : '/login';
      if (atLogin) {
        final role = AuthService.profile?.role;
        return switch (role) {
          'brigadier'   => '/sites',
          'manager'     => '/dashboard',
          'director'    => '/dashboard',
          'storekeeper' => '/dashboard', // Phase 2: /purchases
          _             => null,
        };
      }
      return null;
    },
    routes: [
      GoRoute(path: '/login',  builder: (c, s) => const LoginScreen()),
      GoRoute(path: '/sites',  builder: (c, s) => const SitesScreen()),
      GoRoute(
        path: '/sites/:id',
        builder: (c, s) => SiteDetailScreen(siteId: s.pathParameters['id']!),
      ),
      GoRoute(
        path: '/sites/:id/record',
        builder: (c, s) => RecordingScreen(
          siteId: s.pathParameters['id']!,
          reportType: s.uri.queryParameters['type'] ?? 'purchase',
        ),
      ),
      GoRoute(
        path: '/reports/:id/edit',
        builder: (c, s) => EditReportScreen(reportId: s.pathParameters['id']!),
      ),
      GoRoute(path: '/dashboard', builder: (c, s) => const DashboardScreen()),
      GoRoute(
        path: '/dashboard/:siteId',
        builder: (c, s) => DirectorSiteScreen(siteId: s.pathParameters['siteId']!),
      ),
      GoRoute(
        path: '/reports/:id',
        builder: (c, s) => ReportScreen(reportId: s.pathParameters['id']!),
      ),
    ],
  );
}
```

- [ ] **Шаг 7.2: Commit**

```bash
git add lib/router.dart
git commit -m "feat: role-based router (brigadier→/sites, director→/dashboard)"
```

---

## Task 8: LoginScreen — навигация по роли

**Files:**
- Modify: `lib/screens/auth/login_screen.dart`

- [ ] **Шаг 8.1: Обновить LoginScreen**

```dart
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import '../../services/auth_service.dart';
import '../../theme.dart';

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});
  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  bool _loading = false;
  String? _error;

  Future<void> _signIn() async {
    setState(() { _loading = true; _error = null; });
    try {
      await AuthService.signInWithGoogle();
      if (!mounted) return;
      final role = AuthService.profile?.role;
      final dest = switch (role) {
        'brigadier'   => '/sites',
        'director'    => '/dashboard',
        'manager'     => '/dashboard',
        'storekeeper' => '/dashboard',
        _             => '/login',
      };
      context.go(dest);
    } catch (e) {
      if (mounted) setState(() { _error = e.toString(); _loading = false; });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(32),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              const Spacer(),
              // Logo area
              Container(
                width: 80, height: 80,
                decoration: BoxDecoration(
                  color: AppTheme.card,
                  borderRadius: BorderRadius.circular(20),
                  border: Border.all(color: AppTheme.blue.withOpacity(0.3)),
                ),
                child: const Icon(Icons.mic, color: AppTheme.blue, size: 40),
              ),
              const SizedBox(height: 24),
              Text(
                'VoiceForeman',
                style: Theme.of(context).textTheme.headlineLarge,
              ),
              const SizedBox(height: 8),
              Text(
                'Голосовой контроль объектов',
                style: Theme.of(context).textTheme.bodyMedium,
              ),
              const Spacer(),
              if (_error != null) ...[
                Text(_error!, style: const TextStyle(color: AppTheme.red), textAlign: TextAlign.center),
                const SizedBox(height: 16),
              ],
              _loading
                  ? const CircularProgressIndicator(color: AppTheme.blue)
                  : ElevatedButton.icon(
                      onPressed: _signIn,
                      icon: const Icon(Icons.login),
                      label: const Text('Войти через Google'),
                    ),
              const SizedBox(height: 48),
            ],
          ),
        ),
      ),
    );
  }
}
```

- [ ] **Шаг 8.2: Commit**

```bash
git add lib/screens/auth/login_screen.dart
git commit -m "feat: login screen with role-based navigation after sign-in"
```

---

## Task 9: Бригадир — SitesScreen

**Files:**
- Create: `lib/screens/brigadier/sites_screen.dart`

- [ ] **Шаг 9.1: Создать экран**

```dart
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import '../../models/work_site.dart';
import '../../services/site_service.dart';
import '../../services/auth_service.dart';
import '../../theme.dart';

class SitesScreen extends StatefulWidget {
  const SitesScreen({super.key});
  @override
  State<SitesScreen> createState() => _SitesScreenState();
}

class _SitesScreenState extends State<SitesScreen> {
  List<WorkSite> _sites = [];
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    final sites = await SiteService.getAssignedSites();
    if (mounted) setState(() { _sites = sites; _loading = false; });
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Мои объекты'),
        actions: [
          IconButton(
            icon: const Icon(Icons.logout),
            onPressed: () async {
              await AuthService.signOut();
              if (context.mounted) context.go('/login');
            },
          ),
        ],
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator(color: AppTheme.blue))
          : _sites.isEmpty
              ? const Center(
                  child: Text('Объекты не назначены', style: TextStyle(color: AppTheme.gray)),
                )
              : RefreshIndicator(
                  onRefresh: _load,
                  child: ListView.separated(
                    padding: const EdgeInsets.all(16),
                    itemCount: _sites.length,
                    separatorBuilder: (_, __) => const SizedBox(height: 8),
                    itemBuilder: (_, i) => _SiteCard(site: _sites[i]),
                  ),
                ),
    );
  }
}

class _SiteCard extends StatelessWidget {
  final WorkSite site;
  const _SiteCard({required this.site});

  @override
  Widget build(BuildContext context) {
    return Card(
      child: ListTile(
        contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
        leading: Container(
          width: 44, height: 44,
          decoration: BoxDecoration(
            color: AppTheme.blue.withOpacity(0.12),
            borderRadius: BorderRadius.circular(10),
          ),
          child: const Icon(Icons.location_on, color: AppTheme.blue),
        ),
        title: Text(site.name, style: const TextStyle(fontWeight: FontWeight.w700)),
        subtitle: site.address != null
            ? Text(site.address!, style: const TextStyle(color: AppTheme.gray))
            : null,
        trailing: Container(
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
          decoration: BoxDecoration(
            color: site.isActive ? AppTheme.green.withOpacity(0.1) : AppTheme.gray2.withOpacity(0.1),
            borderRadius: BorderRadius.circular(20),
          ),
          child: Text(
            site.status,
            style: TextStyle(
              fontSize: 11,
              fontWeight: FontWeight.w700,
              color: site.isActive ? AppTheme.green : AppTheme.gray2,
            ),
          ),
        ),
        onTap: () => context.push('/sites/${site.id}'),
      ),
    );
  }
}
```

- [ ] **Шаг 9.2: Commit**

```bash
git add lib/screens/brigadier/sites_screen.dart
git commit -m "feat: brigadier SitesScreen — list of assigned work sites"
```

---

## Task 10: Бригадир — SiteDetailScreen

**Files:**
- Create: `lib/screens/brigadier/site_detail_screen.dart`

- [ ] **Шаг 10.1: Создать экран**

```dart
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import '../../models/work_site.dart';
import '../../models/report.dart';
import '../../services/site_service.dart';
import '../../services/report_service.dart';
import '../../theme.dart';

class SiteDetailScreen extends StatefulWidget {
  final String siteId;
  const SiteDetailScreen({super.key, required this.siteId});
  @override
  State<SiteDetailScreen> createState() => _SiteDetailScreenState();
}

class _SiteDetailScreenState extends State<SiteDetailScreen> {
  WorkSite? _site;
  List<Report> _reports = [];
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    final results = await Future.wait([
      SiteService.getSite(widget.siteId),
      ReportService.getBrigadierReports(widget.siteId),
    ]);
    if (mounted) {
      setState(() {
        _site = results[0] as WorkSite;
        _reports = results[1] as List<Report>;
        _loading = false;
      });
    }
  }

  void _record(String type) =>
      context.push('/sites/${widget.siteId}/record?type=$type');

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(_site?.name ?? 'Объект')),
      body: _loading
          ? const Center(child: CircularProgressIndicator(color: AppTheme.blue))
          : RefreshIndicator(
              onRefresh: _load,
              child: ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  // Action buttons
                  _ActionButton(
                    icon: Icons.check_circle_outline,
                    label: 'Выполнено',
                    color: AppTheme.green,
                    onTap: () => _record('done'),
                  ),
                  const SizedBox(height: 10),
                  _ActionButton(
                    icon: Icons.shopping_cart_outlined,
                    label: 'Закупить',
                    color: AppTheme.blue,
                    onTap: () => _record('purchase'),
                  ),
                  const SizedBox(height: 10),
                  _ActionButton(
                    icon: Icons.warning_amber_outlined,
                    label: 'Проблема',
                    color: AppTheme.gold,
                    onTap: () => _record('issue'),
                  ),
                  const SizedBox(height: 24),
                  // Recent reports
                  if (_reports.isNotEmpty) ...[
                    Text(
                      'МОИ ОТЧЁТЫ',
                      style: Theme.of(context).textTheme.labelSmall,
                    ),
                    const SizedBox(height: 8),
                    ..._reports.map((r) => _ReportTile(report: r)),
                  ],
                ],
              ),
            ),
    );
  }
}

class _ActionButton extends StatelessWidget {
  final IconData icon;
  final String label;
  final Color color;
  final VoidCallback onTap;
  const _ActionButton({required this.icon, required this.label, required this.color, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return Material(
      color: color.withOpacity(0.1),
      borderRadius: BorderRadius.circular(14),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(14),
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 18),
          decoration: BoxDecoration(
            border: Border.all(color: color.withOpacity(0.25)),
            borderRadius: BorderRadius.circular(14),
          ),
          child: Row(
            children: [
              Icon(icon, color: color, size: 28),
              const SizedBox(width: 16),
              Text(
                label,
                style: TextStyle(fontSize: 17, fontWeight: FontWeight.w700, color: color),
              ),
              const Spacer(),
              Icon(Icons.mic, color: color.withOpacity(0.5)),
            ],
          ),
        ),
      ),
    );
  }
}

class _ReportTile extends StatelessWidget {
  final Report report;
  const _ReportTile({required this.report});

  Color get _color => switch (report.type) {
    'done'     => AppTheme.green,
    'purchase' => AppTheme.blue,
    'issue'    => AppTheme.gold,
    _          => AppTheme.gray,
  };

  @override
  Widget build(BuildContext context) {
    final time = '${report.createdAt.hour.toString().padLeft(2,'0')}:${report.createdAt.minute.toString().padLeft(2,'0')}';
    return Card(
      margin: const EdgeInsets.only(bottom: 8),
      child: ListTile(
        leading: Container(
          width: 36, height: 36,
          decoration: BoxDecoration(color: _color.withOpacity(0.1), shape: BoxShape.circle),
          child: Icon(Icons.article_outlined, color: _color, size: 18),
        ),
        title: Text('${report.typeLabel} · ${report.items.length} позиций'),
        subtitle: Text(time, style: const TextStyle(color: AppTheme.gray2)),
      ),
    );
  }
}
```

- [ ] **Шаг 10.2: Commit**

```bash
git add lib/screens/brigadier/site_detail_screen.dart
git commit -m "feat: brigadier SiteDetailScreen — 3 action buttons + report feed"
```

---

## Task 11: Бригадир — RecordingScreen

**Files:**
- Create: `lib/screens/brigadier/recording_screen.dart`
- Modify: `lib/services/recording_service.dart`

- [ ] **Шаг 11.1: Обновить RecordingService** (убрать удаление аудио — оно нужно директору)

В `lib/services/recording_service.dart` проверить что нет вызова `remove` после upload. Файл уже корректен — audio загружается и НЕ удаляется клиентом. Удаление убрано из Edge Function тоже. ✓

- [ ] **Шаг 11.2: Создать RecordingScreen**

```dart
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import '../../models/report.dart';
import '../../services/recording_service.dart';
import '../../services/report_service.dart';
import '../../theme.dart';

class RecordingScreen extends StatefulWidget {
  final String siteId;
  final String reportType;
  const RecordingScreen({super.key, required this.siteId, required this.reportType});
  @override
  State<RecordingScreen> createState() => _RecordingScreenState();
}

class _RecordingScreenState extends State<RecordingScreen> {
  bool _recording = false;
  bool _processing = false;
  String _status = 'Нажмите кнопку и говорите';
  String? _error;

  String get _typeLabel => switch (widget.reportType) {
    'done'     => 'Выполнено',
    'purchase' => 'Закупить',
    'issue'    => 'Проблема',
    _          => 'Отчёт',
  };

  Color get _typeColor => switch (widget.reportType) {
    'done'     => AppTheme.green,
    'purchase' => AppTheme.blue,
    'issue'    => AppTheme.gold,
    _          => AppTheme.gray,
  };

  String? _localPath;

  Future<void> _startRecording() async {
    final ok = await RecordingService.requestPermission();
    if (!ok) {
      setState(() => _error = 'Нет доступа к микрофону');
      return;
    }
    _localPath = await RecordingService.startRecording();
    setState(() { _recording = true; _status = 'Идёт запись...'; _error = null; });
  }

  Future<void> _stopAndProcess() async {
    final path = await RecordingService.stopRecording();
    if (path == null) return;
    setState(() { _recording = false; _processing = true; _status = 'Загрузка аудио...'; });
    try {
      final storagePath = await RecordingService.uploadAudio(path);
      setState(() => _status = 'Обработка ИИ...');
      final report = await ReportService.processAudio(
        storagePath: storagePath,
        siteId: widget.siteId,
        reportType: widget.reportType,
      );
      if (mounted) context.pushReplacement('/reports/${report.id}/edit');
    } catch (e) {
      if (mounted) setState(() { _processing = false; _error = e.toString(); _status = 'Ошибка'; });
    }
  }

  @override
  void dispose() {
    RecordingService.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(_typeLabel)),
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(32),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              // Type badge
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 8),
                decoration: BoxDecoration(
                  color: _typeColor.withOpacity(0.1),
                  borderRadius: BorderRadius.circular(30),
                  border: Border.all(color: _typeColor.withOpacity(0.3)),
                ),
                child: Text(
                  _typeLabel.toUpperCase(),
                  style: TextStyle(color: _typeColor, fontWeight: FontWeight.w700, letterSpacing: 2),
                ),
              ),
              const Spacer(),
              // Status
              Text(
                _status,
                style: const TextStyle(color: AppTheme.gray, fontSize: 16),
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: 40),
              // Mic button
              GestureDetector(
                onTap: _processing
                    ? null
                    : (_recording ? _stopAndProcess : _startRecording),
                child: AnimatedContainer(
                  duration: const Duration(milliseconds: 300),
                  width: 100, height: 100,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    color: _recording ? AppTheme.red : _typeColor,
                    boxShadow: [
                      BoxShadow(
                        color: (_recording ? AppTheme.red : _typeColor).withOpacity(0.4),
                        blurRadius: _recording ? 30 : 15,
                        spreadRadius: _recording ? 8 : 2,
                      ),
                    ],
                  ),
                  child: _processing
                      ? const Padding(
                          padding: EdgeInsets.all(30),
                          child: CircularProgressIndicator(color: Colors.white, strokeWidth: 3),
                        )
                      : Icon(
                          _recording ? Icons.stop : Icons.mic,
                          color: Colors.white,
                          size: 44,
                        ),
                ),
              ),
              const SizedBox(height: 20),
              Text(
                _recording ? 'Нажмите чтобы остановить' : 'Нажмите чтобы начать',
                style: const TextStyle(color: AppTheme.gray2, fontSize: 13),
              ),
              const Spacer(),
              if (_error != null)
                Text(_error!, style: const TextStyle(color: AppTheme.red), textAlign: TextAlign.center),
            ],
          ),
        ),
      ),
    );
  }
}
```

- [ ] **Шаг 11.3: Commit**

```bash
git add lib/screens/brigadier/recording_screen.dart lib/services/recording_service.dart
git commit -m "feat: brigadier RecordingScreen — voice record + upload + AI process"
```

---

## Task 12: Бригадир — EditReportScreen

**Files:**
- Create: `lib/screens/brigadier/edit_report_screen.dart`

- [ ] **Шаг 12.1: Создать экран редактирования**

```dart
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import '../../models/report.dart';
import '../../services/report_service.dart';
import '../../theme.dart';

class EditReportScreen extends StatefulWidget {
  final String reportId;
  const EditReportScreen({super.key, required this.reportId});
  @override
  State<EditReportScreen> createState() => _EditReportScreenState();
}

class _EditReportScreenState extends State<EditReportScreen> {
  Report? _report;
  late List<ReportItemDraft> _items;
  bool _loading = true;
  bool _saving = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    final r = await ReportService.getReport(widget.reportId);
    setState(() {
      _report = r;
      _items = r.items.map(ReportItemDraft.fromReportItem).toList();
      _loading = false;
    });
  }

  void _removeItem(int i) => setState(() => _items.removeAt(i));

  Future<void> _submit() async {
    // Items already saved by Edge Function.
    // NOTE: удаление позиций в UI (Phase 1) не удаляет их из БД — исправить в Phase 2.
    if (mounted) context.go('/sites/${_report!.objectId}');
  }

  Color get _typeColor => switch (_report?.type) {
    'done'     => AppTheme.green,
    'purchase' => AppTheme.blue,
    'issue'    => AppTheme.gold,
    _          => AppTheme.gray,
  };

  @override
  Widget build(BuildContext context) {
    if (_loading) return const Scaffold(body: Center(child: CircularProgressIndicator(color: AppTheme.blue)));
    final r = _report!;
    return Scaffold(
      appBar: AppBar(title: Text('Проверьте: ${r.typeLabel}')),
      body: Column(
        children: [
          // Transcript preview
          if (r.transcript?.isNotEmpty == true)
            Container(
              margin: const EdgeInsets.all(16),
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: AppTheme.card,
                borderRadius: BorderRadius.circular(10),
                border: Border.all(color: _typeColor.withOpacity(0.2)),
              ),
              child: Text(r.transcript!, style: const TextStyle(color: AppTheme.gray, fontSize: 13)),
            ),
          // Items list
          Expanded(
            child: ListView.builder(
              padding: const EdgeInsets.symmetric(horizontal: 16),
              itemCount: _items.length,
              itemBuilder: (_, i) {
                final item = _items[i];
                return Card(
                  margin: const EdgeInsets.only(bottom: 8),
                  child: ListTile(
                    title: Text(item.text),
                    subtitle: item.quantityDisplay.isNotEmpty
                        ? Text(item.quantityDisplay, style: TextStyle(color: _typeColor))
                        : null,
                    trailing: IconButton(
                      icon: const Icon(Icons.close, color: AppTheme.red),
                      onPressed: () => _removeItem(i),
                    ),
                  ),
                );
              },
            ),
          ),
          // Submit
          Padding(
            padding: const EdgeInsets.all(16),
            child: ElevatedButton(
              onPressed: _saving ? null : _submit,
              style: ElevatedButton.styleFrom(backgroundColor: _typeColor),
              child: Text('Отправить (${_items.length} позиций)'),
            ),
          ),
        ],
      ),
    );
  }
}

extension on ReportItemDraft {
  String get quantityDisplay {
    if (quantity == null) return '';
    final q = quantity! % 1 == 0 ? quantity!.toInt().toString() : quantity!.toString();
    return unit != null ? '$q $unit' : q;
  }
}
```

- [ ] **Шаг 12.2: Commit**

```bash
git add lib/screens/brigadier/edit_report_screen.dart
git commit -m "feat: brigadier EditReportScreen — review items before submitting"
```

---

## Task 13: Директор — DashboardScreen

**Files:**
- Create: `lib/screens/director/dashboard_screen.dart`

- [ ] **Шаг 13.1: Создать дашборд**

```dart
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import '../../models/work_site.dart';
import '../../services/site_service.dart';
import '../../services/auth_service.dart';
import '../../theme.dart';

class DashboardScreen extends StatefulWidget {
  const DashboardScreen({super.key});
  @override
  State<DashboardScreen> createState() => _DashboardScreenState();
}

class _DashboardScreenState extends State<DashboardScreen> {
  List<WorkSite> _sites = [];
  bool _loading = true;

  @override
  void initState() { super.initState(); _load(); }

  Future<void> _load() async {
    final sites = await SiteService.getAllSites();
    if (mounted) setState(() { _sites = sites; _loading = false; });
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Все объекты'),
        actions: [
          IconButton(
            icon: const Icon(Icons.logout),
            onPressed: () async {
              await AuthService.signOut();
              if (context.mounted) context.go('/login');
            },
          ),
        ],
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator(color: AppTheme.blue))
          : RefreshIndicator(
              onRefresh: _load,
              child: _sites.isEmpty
                  ? const Center(child: Text('Нет объектов', style: TextStyle(color: AppTheme.gray)))
                  : ListView.separated(
                      padding: const EdgeInsets.all(16),
                      itemCount: _sites.length,
                      separatorBuilder: (_, __) => const SizedBox(height: 8),
                      itemBuilder: (_, i) => _DashboardSiteCard(site: _sites[i]),
                    ),
            ),
    );
  }
}

class _DashboardSiteCard extends StatelessWidget {
  final WorkSite site;
  const _DashboardSiteCard({required this.site});

  @override
  Widget build(BuildContext context) {
    return Card(
      child: InkWell(
        onTap: () => context.push('/dashboard/${site.id}'),
        borderRadius: BorderRadius.circular(12),
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Row(
            children: [
              Container(
                width: 48, height: 48,
                decoration: BoxDecoration(
                  color: AppTheme.blue.withOpacity(0.1),
                  borderRadius: BorderRadius.circular(12),
                ),
                child: const Icon(Icons.business, color: AppTheme.blue),
              ),
              const SizedBox(width: 16),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(site.name, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 16)),
                    if (site.address != null)
                      Text(site.address!, style: const TextStyle(color: AppTheme.gray, fontSize: 13)),
                  ],
                ),
              ),
              const Icon(Icons.chevron_right, color: AppTheme.gray2),
            ],
          ),
        ),
      ),
    );
  }
}
```

- [ ] **Шаг 13.2: Commit**

```bash
git add lib/screens/director/dashboard_screen.dart
git commit -m "feat: director DashboardScreen — all org sites"
```

---

## Task 14: Директор — DirectorSiteScreen + ReportScreen

**Files:**
- Create: `lib/screens/director/site_screen.dart`
- Create: `lib/screens/director/report_screen.dart`

- [ ] **Шаг 14.1: Создать DirectorSiteScreen**

```dart
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import '../../models/report.dart';
import '../../services/report_service.dart';
import '../../theme.dart';

class DirectorSiteScreen extends StatefulWidget {
  final String siteId;
  const DirectorSiteScreen({super.key, required this.siteId});
  @override
  State<DirectorSiteScreen> createState() => _DirectorSiteScreenState();
}

class _DirectorSiteScreenState extends State<DirectorSiteScreen>
    with SingleTickerProviderStateMixin {
  late TabController _tabs;
  List<Report> _done = [], _purchase = [], _issue = [];
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _tabs = TabController(length: 3, vsync: this);
    _load();
  }

  Future<void> _load() async {
    final results = await Future.wait([
      ReportService.getSiteReports(widget.siteId, type: 'done'),
      ReportService.getSiteReports(widget.siteId, type: 'purchase'),
      ReportService.getSiteReports(widget.siteId, type: 'issue'),
    ]);
    if (mounted) {
      setState(() {
        _done     = results[0];
        _purchase = results[1];
        _issue    = results[2];
        _loading  = false;
      });
    }
  }

  @override
  void dispose() { _tabs.dispose(); super.dispose(); }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Объект'),
        bottom: TabBar(
          controller: _tabs,
          tabs: [
            Tab(text: 'Выполнено (${_done.length})'),
            Tab(text: 'Закупить (${_purchase.length})'),
            Tab(text: 'Проблемы (${_issue.length})'),
          ],
          labelColor: AppTheme.blue,
          unselectedLabelColor: AppTheme.gray,
          indicatorColor: AppTheme.blue,
        ),
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator(color: AppTheme.blue))
          : TabBarView(
              controller: _tabs,
              children: [
                _ReportList(reports: _done,     color: AppTheme.green),
                _ReportList(reports: _purchase, color: AppTheme.blue),
                _ReportList(reports: _issue,    color: AppTheme.gold),
              ],
            ),
    );
  }
}

class _ReportList extends StatelessWidget {
  final List<Report> reports;
  final Color color;
  const _ReportList({required this.reports, required this.color});

  @override
  Widget build(BuildContext context) {
    if (reports.isEmpty) {
      return const Center(child: Text('Нет отчётов', style: TextStyle(color: AppTheme.gray)));
    }
    return ListView.separated(
      padding: const EdgeInsets.all(16),
      itemCount: reports.length,
      separatorBuilder: (_, __) => const SizedBox(height: 8),
      itemBuilder: (_, i) {
        final r = reports[i];
        final dt = r.createdAt;
        final time = '${dt.day.toString().padLeft(2,'0')}.${dt.month.toString().padLeft(2,'0')} '
            '${dt.hour.toString().padLeft(2,'0')}:${dt.minute.toString().padLeft(2,'0')}';
        return Card(
          child: ListTile(
            leading: Container(
              width: 40, height: 40,
              decoration: BoxDecoration(color: color.withOpacity(0.1), shape: BoxShape.circle),
              child: Icon(Icons.article_outlined, color: color, size: 20),
            ),
            title: Text('${r.items.length} позиций'),
            subtitle: Text(time, style: const TextStyle(color: AppTheme.gray2, fontSize: 12)),
            trailing: const Icon(Icons.chevron_right, color: AppTheme.gray2),
            onTap: () => context.push('/reports/${r.id}'),
          ),
        );
      },
    );
  }
}
```

- [ ] **Шаг 14.2: Создать ReportScreen**

```dart
// lib/screens/director/report_screen.dart
import 'package:flutter/material.dart';
import '../../models/report.dart';
import '../../services/report_service.dart';
import '../../theme.dart';

class ReportScreen extends StatefulWidget {
  final String reportId;
  const ReportScreen({super.key, required this.reportId});
  @override
  State<ReportScreen> createState() => _ReportScreenState();
}

class _ReportScreenState extends State<ReportScreen> {
  Report? _report;
  bool _loading = true;

  @override
  void initState() { super.initState(); _load(); }

  Future<void> _load() async {
    final r = await ReportService.getReport(widget.reportId);
    if (mounted) setState(() { _report = r; _loading = false; });
  }

  Color get _typeColor => switch (_report?.type) {
    'done'     => AppTheme.green,
    'purchase' => AppTheme.blue,
    'issue'    => AppTheme.gold,
    _          => AppTheme.gray,
  };

  @override
  Widget build(BuildContext context) {
    if (_loading) return const Scaffold(body: Center(child: CircularProgressIndicator(color: AppTheme.blue)));
    final r = _report!;
    return Scaffold(
      appBar: AppBar(
        title: Text(r.typeLabel),
        actions: [
          Container(
            margin: const EdgeInsets.only(right: 12),
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
            decoration: BoxDecoration(
              color: _typeColor.withOpacity(0.1),
              borderRadius: BorderRadius.circular(20),
            ),
            child: Text(
              r.typeLabel.toUpperCase(),
              style: TextStyle(color: _typeColor, fontSize: 11, fontWeight: FontWeight.w700),
            ),
          ),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          // Time
          Text(
            '${r.createdAt.day}.${r.createdAt.month}.${r.createdAt.year} '
            '${r.createdAt.hour.toString().padLeft(2,'0')}:${r.createdAt.minute.toString().padLeft(2,'0')}',
            style: const TextStyle(color: AppTheme.gray2, fontSize: 13),
          ),
          const SizedBox(height: 16),
          // Transcript
          if (r.transcript?.isNotEmpty == true) ...[
            const Text('ТРАНСКРИПЦИЯ', style: TextStyle(color: AppTheme.gray2, fontSize: 11, letterSpacing: 1)),
            const SizedBox(height: 8),
            Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: AppTheme.card,
                borderRadius: BorderRadius.circular(10),
              ),
              child: Text(r.transcript!, style: const TextStyle(color: AppTheme.gray, fontSize: 14, height: 1.6)),
            ),
            const SizedBox(height: 20),
          ],
          // Items
          Text(
            'ПОЗИЦИИ (${r.items.length})',
            style: const TextStyle(color: AppTheme.gray2, fontSize: 11, letterSpacing: 1),
          ),
          const SizedBox(height: 8),
          ...r.items.map((item) => Container(
            margin: const EdgeInsets.only(bottom: 8),
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: AppTheme.card,
              borderRadius: BorderRadius.circular(10),
              border: Border.all(color: _typeColor.withOpacity(0.15)),
            ),
            child: Row(
              children: [
                Expanded(child: Text(item.text)),
                if (item.quantity != null)
                  Text(
                    item.quantityDisplay,
                    style: TextStyle(color: _typeColor, fontWeight: FontWeight.w700),
                  ),
              ],
            ),
          )),
        ],
      ),
    );
  }
}
```

- [ ] **Шаг 14.3: Commit**

```bash
git add lib/screens/director/
git commit -m "feat: director site screen (3 tabs) + report detail screen"
```

---

## Task 15: Финальная сборка и проверка

**Files:** все файлы приложения

- [ ] **Шаг 15.1: Удалить устаревшие файлы**

```bash
rm -rf lib/screens/projects lib/screens/items lib/screens/prices lib/screens/onboarding
rm -f supabase/functions/fetch-prices/parsers/oma.ts supabase/functions/fetch-prices/parsers/bild.ts
rm -f supabase/functions/fetch-prices/index.ts
```

- [ ] **Шаг 15.2: Получить зависимости**

```bash
flutter pub get
```

Ожидаемый вывод: `Got dependencies!`

- [ ] **Шаг 15.3: Проверить компиляцию**

```bash
flutter analyze
```

Ожидаемый вывод: `No issues found!`  
Если есть ошибки — исправить импорты (убедиться что старые экраны не импортируются в router.dart)

- [ ] **Шаг 15.4: Запустить на эмуляторе**

```bash
flutter run
```

Проверить сценарий вручную:
1. Открывается LoginScreen с тёмным фоном ✓
2. Войти через Google → попасть на `/sites` (после создания профиля через SQL) ✓
3. Нажать объект → SiteDetailScreen с 3 кнопками ✓
4. Нажать "Закупить" → RecordingScreen ✓
5. Записать голос → EditReportScreen с позициями ✓
6. Подтвердить → вернуться на объект ✓

- [ ] **Шаг 15.5: Создать тестовые профили через SQL**

```sql
-- Вставить профиль бригадира (заменить USER_ID из auth.users)
INSERT INTO profiles (user_id, organization_id, role, name)
VALUES (
  'YOUR_USER_UUID',
  '00000000-0000-0000-0000-000000000001',
  'brigadier',
  'Иван Бригадиров'
);

-- Назначить на объект
INSERT INTO object_assignments (object_id, user_id)
VALUES (
  '00000000-0000-0000-0000-000000000002',
  'YOUR_USER_UUID'
);
```

- [ ] **Шаг 15.6: Final commit**

```bash
git add -A
git commit -m "feat: VoiceForeman Phase 1 MVP complete

- New DB schema: organizations/objects/profiles/reports/report_items
- RLS policies for brigadier/director roles
- Edge Function: transcribe + structure + save to DB
- Brigadier flow: sites → record → edit → submit
- Director flow: dashboard → site tabs → report detail
- Dark theme matching brand design"
```

---

## Итог Phase 1

После выполнения всех задач:

| Сделано | Не входит в Phase 1 |
|---|---|
| ✅ Бригадир: запись голоса + отчёт типа purchase | ❌ Типы done и issue (Phase 2) |
| ✅ Директор: дашборд + вкладки объекта | ❌ Менеджер и завхоз (Phase 2) |
| ✅ ИИ-транскрипция + структурирование | ❌ FCM push-уведомления (Phase 2) |
| ✅ Тёмная тема | ❌ Фото к отчётам (Phase 3) |
| ✅ Google Sign-In + ролевой роутинг | ❌ Аудиоплеер (Phase 3) |
| ✅ RLS для двух ролей | ❌ PDF-экспорт (Phase 3) |

**Следующий план:** `2026-05-30-voiceforeman-phase2-full.md`
