-- RLS политики VoiceForeman
alter table organizations     enable row level security;
alter table objects            enable row level security;
alter table profiles           enable row level security;
alter table object_assignments enable row level security;
alter table reports            enable row level security;
alter table report_items       enable row level security;

-- Вспомогательные функции
create or replace function get_my_org_id()
returns uuid language sql security definer stable as $$
  select organization_id from profiles where user_id = auth.uid() limit 1;
$$;

create or replace function get_my_role()
returns text language sql security definer stable as $$
  select role from profiles where user_id = auth.uid() limit 1;
$$;

create or replace function is_assigned_to_object(obj_id uuid)
returns boolean language sql security definer stable as $$
  select exists (
    select 1 from object_assignments
    where object_id = obj_id and user_id = auth.uid()
  );
$$;

-- Organizations: только своя
create policy "org_select" on organizations for select
  using (id = get_my_org_id());

create policy "org_update_director" on organizations for update
  using (id = get_my_org_id() and get_my_role() = 'director');

-- Objects: директор/менеджер видят все в орг; бригадир — только назначенные
create policy "objects_select" on objects for select
  using (
    organization_id = get_my_org_id() and (
      get_my_role() in ('director','manager','storekeeper')
      or is_assigned_to_object(id)
    )
  );

create policy "objects_insert_director" on objects for insert
  with check (organization_id = get_my_org_id() and get_my_role() = 'director');

create policy "objects_update_director" on objects for update
  using (organization_id = get_my_org_id() and get_my_role() = 'director');

-- Profiles: видят всех в своей орг
create policy "profiles_select" on profiles for select
  using (organization_id = get_my_org_id());

create policy "profiles_insert_director" on profiles for insert
  with check (organization_id = get_my_org_id() and get_my_role() = 'director');

create policy "profiles_update_self" on profiles for update
  using (user_id = auth.uid());

-- Object assignments: директор управляет
create policy "assignments_select" on object_assignments for select
  using (
    exists (
      select 1 from objects o
      where o.id = object_id and o.organization_id = get_my_org_id()
    )
  );

create policy "assignments_manage_director" on object_assignments for all
  using (
    exists (
      select 1 from objects o
      where o.id = object_id and o.organization_id = get_my_org_id()
    ) and get_my_role() = 'director'
  );

-- Reports: бригадир создаёт на своих объектах; остальные читают по роли
create policy "reports_select" on reports for select
  using (
    exists (
      select 1 from objects o
      where o.id = object_id and o.organization_id = get_my_org_id()
    ) and (
      get_my_role() in ('director','manager')
      or (get_my_role() = 'storekeeper' and (
        select type from reports r where r.id = reports.id
      ) = 'purchase')
      or (get_my_role() = 'brigadier' and author_id = auth.uid())
    )
  );

create policy "reports_insert_brigadier" on reports for insert
  with check (
    author_id = auth.uid()
    and get_my_role() = 'brigadier'
    and is_assigned_to_object(object_id)
  );

-- Report items: следуют за правами на отчёт
create policy "items_select" on report_items for select
  using (
    exists (
      select 1 from reports r
      join objects o on o.id = r.object_id
      where r.id = report_id and o.organization_id = get_my_org_id()
    )
  );

create policy "items_insert" on report_items for insert
  with check (
    exists (
      select 1 from reports r
      where r.id = report_id and r.author_id = auth.uid()
    )
  );

create policy "items_update_status" on report_items for update
  using (
    exists (
      select 1 from reports r
      join objects o on o.id = r.object_id
      where r.id = report_id and o.organization_id = get_my_org_id()
    ) and get_my_role() in ('director','manager','storekeeper')
  );
