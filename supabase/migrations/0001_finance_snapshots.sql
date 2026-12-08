-- One JSON snapshot of the plan per signed-in user.
create table if not exists public.finance_snapshots (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  constraint finance_snapshots_size check (pg_column_size(data) <= 2 * 1024 * 1024)
);

alter table public.finance_snapshots enable row level security;

create policy "Users read their own snapshot"
  on public.finance_snapshots for select
  using ((select auth.uid()) = user_id);

create policy "Users insert their own snapshot"
  on public.finance_snapshots for insert
  with check ((select auth.uid()) = user_id);

create policy "Users update their own snapshot"
  on public.finance_snapshots for update
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users delete their own snapshot"
  on public.finance_snapshots for delete
  using ((select auth.uid()) = user_id);
