-- Базарок.by: согласование схемы с обновлённым сайтом.
-- Выполнять в Supabase SQL Editor. Не удаляет существующие объявления.
alter table public.listings add column if not exists seller_id uuid references auth.users(id) on delete cascade;
alter table public.listings add column if not exists title text;
alter table public.listings add column if not exists description text;
alter table public.listings add column if not exists price numeric(12,2);
alter table public.listings add column if not exists city text;
alter table public.listings add column if not exists category text;
alter table public.listings add column if not exists image_url text;
alter table public.listings add column if not exists status text default 'active';
alter table public.listings add column if not exists created_at timestamptz default now();
-- Совместимость с ранней версией, где владелец мог храниться в user_id.
do $$ begin
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='listings' and column_name='user_id') then
    execute 'update public.listings set seller_id = user_id where seller_id is null';
  end if;
end $$;
create table if not exists public.favorites (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  listing_id uuid not null references public.listings(id) on delete cascade,
  created_at timestamptz default now(),
  unique(user_id, listing_id)
);
alter table public.favorites enable row level security;
drop policy if exists "Users manage own favorites" on public.favorites;
create policy "Users manage own favorites" on public.favorites for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
alter table public.listings enable row level security;
drop policy if exists "Anyone can view active listings" on public.listings;
create policy "Anyone can view active listings" on public.listings for select to anon, authenticated using (status = 'active' or seller_id = auth.uid());
drop policy if exists "Authenticated users create own listings" on public.listings;
create policy "Authenticated users create own listings" on public.listings for insert to authenticated with check (seller_id = auth.uid());
drop policy if exists "Owners update own listings" on public.listings;
create policy "Owners update own listings" on public.listings for update to authenticated using (seller_id = auth.uid()) with check (seller_id = auth.uid());
drop policy if exists "Owners delete own listings" on public.listings;
create policy "Owners delete own listings" on public.listings for delete to authenticated using (seller_id = auth.uid());
-- Для фото: bucket listing-images должен существовать и быть public.
insert into storage.buckets (id, name, public) values ('listing-images','listing-images',true) on conflict (id) do update set public=true;
drop policy if exists "Public read listing images" on storage.objects;
create policy "Public read listing images" on storage.objects for select to anon, authenticated using (bucket_id='listing-images');
drop policy if exists "Users upload own listing images" on storage.objects;
create policy "Users upload own listing images" on storage.objects for insert to authenticated with check (bucket_id='listing-images' and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists "Users update own listing images" on storage.objects;
create policy "Users update own listing images" on storage.objects for update to authenticated using (bucket_id='listing-images' and (storage.foldername(name))[1]=auth.uid()::text) with check (bucket_id='listing-images' and (storage.foldername(name))[1]=auth.uid()::text);

-- Модерация и жалобы. Безопасный доступ через profiles.is_admin.
alter table public.profiles add column if not exists is_admin boolean not null default false;
alter table public.listings add column if not exists moderation_note text;
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings(id) on delete cascade,
  reporter_id uuid not null references auth.users(id) on delete cascade,
  reason text not null check (length(reason) between 3 and 120),
  details text check (details is null or length(details) <= 1000),
  status text not null default 'new' check (status in ('new','resolved','dismissed')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references auth.users(id)
);
create index if not exists reports_status_created_idx on public.reports(status, created_at desc);
create index if not exists reports_listing_idx on public.reports(listing_id);
alter table public.reports enable row level security;

-- Пользователь может пожаловаться только на чужое активное объявление.
drop policy if exists "Users submit reports" on public.reports;
create policy "Users submit reports" on public.reports for insert to authenticated
with check (reporter_id = auth.uid() and exists (
  select 1 from public.listings l where l.id = listing_id and l.status = 'active' and l.seller_id <> auth.uid()
));
-- Администраторы видят и обрабатывают все жалобы.
drop policy if exists "Admins read reports" on public.reports;
create policy "Admins read reports" on public.reports for select to authenticated
using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_admin = true));
drop policy if exists "Admins update reports" on public.reports;
create policy "Admins update reports" on public.reports for update to authenticated
using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_admin = true))
with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_admin = true));

-- Администратор видит все объявления, включая скрытые, и может менять их статус/удалять.
drop policy if exists "Admins manage all listings" on public.listings;
create policy "Admins manage all listings" on public.listings for all to authenticated
using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_admin = true))
with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_admin = true));

-- ВАЖНО: после регистрации войдите на сайт, затем замените email ниже на свой адрес
-- и выполните этот отдельный запрос, чтобы назначить себе администратора:
-- update public.profiles p set is_admin = true
-- where p.id = (select id from auth.users where email = 'ВАШ_EMAIL');
