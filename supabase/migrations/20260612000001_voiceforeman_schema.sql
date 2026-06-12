-- VoiceForeman: основная схема БД
-- Организации (один клиент = одна организация)
create table organizations (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  subscription_plan   text check (subscription_plan in ('starter','pro','business')),
  subscription_status text not null default 'trial' check (subscription_status in ('trial','active','cancelled','expired')),
  trial_ends_at       timestamptz default (now() + interval '14 days'),
  stripe_customer_id  text unique,
  created_at  timestamptz not null default now()
);

-- Объекты (стенды, площадки, помещения)
create table objects (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  name            text not null,
  address         text,
  status          text not null default 'active' check (status in ('active','completed','archive')),
  created_at      timestamptz not null default now()
);

-- Профили пользователей и роли
create table profiles (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null unique references auth.users(id) on delete cascade,
  organization_id uuid not null references organizations(id) on delete cascade,
  role            text not null check (role in ('brigadier','manager','director','storekeeper')),
  name            text not null,
  fcm_token       text,
  created_at      timestamptz not null default now()
);

-- Назначение бригадиров на объекты
create table object_assignments (
  id          uuid primary key default gen_random_uuid(),
  object_id   uuid not null references objects(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  assigned_at timestamptz not null default now(),
  unique (object_id, user_id)
);

-- Отчёты
create table reports (
  id          uuid primary key default gen_random_uuid(),
  object_id   uuid not null references objects(id) on delete cascade,
  author_id   uuid not null references auth.users(id),
  type        text not null check (type in ('done','purchase','issue')),
  audio_url   text,
  transcript  text,
  created_at  timestamptz not null default now()
);

-- Позиции отчёта (структурированные ИИ)
create table report_items (
  id          uuid primary key default gen_random_uuid(),
  report_id   uuid not null references reports(id) on delete cascade,
  text        text not null,
  quantity    numeric,
  unit        text,
  status      text not null default 'new' check (status in ('new','accepted','in_transit','purchased')),
  photo_url   text
);

-- Индексы
create index on objects(organization_id);
create index on profiles(user_id);
create index on profiles(organization_id);
create index on object_assignments(object_id);
create index on object_assignments(user_id);
create index on reports(object_id);
create index on reports(author_id);
create index on reports(created_at desc);
create index on report_items(report_id);
create index on report_items(status) where status != 'purchased';

-- Realtime для объектов директора
alter publication supabase_realtime add table reports;
alter publication supabase_realtime add table report_items;
