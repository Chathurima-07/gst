-- Run this in Supabase Dashboard → SQL Editor

-- 1. Create table if missing
create table if not exists app_data (
  id text primary key,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamp with time zone default now()
);

-- 2. Enable Realtime support
alter table app_data replica identity full;

-- 3. Fix RLS policy
alter table app_data enable row level security;

DROP POLICY IF EXISTS "Public read access" ON app_data;
DROP POLICY IF EXISTS "Admin insert" ON app_data;
DROP POLICY IF EXISTS "Admin update" ON app_data;
DROP POLICY IF EXISTS "Admin delete" ON app_data;
DROP POLICY IF EXISTS "Allow read app data" ON app_data;
DROP POLICY IF EXISTS "Allow insert app data" ON app_data;
DROP POLICY IF EXISTS "Allow update app data" ON app_data;
DROP POLICY IF EXISTS "Allow delete app data" ON app_data;

create policy "Allow read app data"
on app_data
for select
using (true);

create policy "Allow insert app data"
on app_data
for insert
with check (true);

create policy "Allow update app data"
on app_data
for update
using (true)
with check (true);

create policy "Allow delete app data"
on app_data
for delete
using (true);

-- 4. Insert default rows
insert into app_data (id, data)
values
('inventory', '[]'::jsonb),
('sales', '[]'::jsonb),
('purchases', '[]'::jsonb),
('settings', '{"invoiceCounter":189,"quotationCounter":1}'::jsonb)
on conflict (id) do nothing;
