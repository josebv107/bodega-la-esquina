-- =============================================================================
-- Bodega La Esquina - Cuaderno de Fiados / Deudores (debtors & debtor_entries)
-- =============================================================================

create table if not exists public.debtors (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 120),
  phone text,
  notes text,
  is_settled boolean not null default false,
  started_at timestamptz not null default now(),
  settled_at timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists public.debtor_entries (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  debtor_id uuid not null references public.debtors(id) on delete cascade,
  sale_id uuid references public.sales(id) on delete set null,
  entry_type text not null default 'item' check (entry_type in ('item', 'payment')),
  description text not null check (char_length(trim(description)) between 1 and 240),
  amount numeric(10,2) not null check (amount >= 0),
  acquired_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null
);

create index if not exists idx_debtors_store_settled
  on public.debtors (store_id, is_settled, updated_at desc);

create index if not exists idx_debtor_entries_debtor_date
  on public.debtor_entries (debtor_id, acquired_at asc);

create index if not exists idx_debtor_entries_store
  on public.debtor_entries (store_id);

create index if not exists idx_debtor_entries_sale_id
  on public.debtor_entries (sale_id);

create index if not exists idx_debtor_entries_created_by
  on public.debtor_entries (created_by);

alter table public.debtors enable row level security;
alter table public.debtor_entries enable row level security;

grant select, insert, update, delete on public.debtors to authenticated;
grant select, insert, update, delete on public.debtor_entries to authenticated;

drop policy if exists "debtors_select_member" on public.debtors;
create policy "debtors_select_member"
  on public.debtors for select
  to authenticated
  using (private.is_store_member(store_id));

drop policy if exists "debtors_insert_member" on public.debtors;
create policy "debtors_insert_member"
  on public.debtors for insert
  to authenticated
  with check (private.is_store_member(store_id));

drop policy if exists "debtors_update_member" on public.debtors;
create policy "debtors_update_member"
  on public.debtors for update
  to authenticated
  using (private.is_store_member(store_id))
  with check (private.is_store_member(store_id));

drop policy if exists "debtors_delete_member" on public.debtors;
create policy "debtors_delete_member"
  on public.debtors for delete
  to authenticated
  using (private.is_store_member(store_id));

drop policy if exists "debtor_entries_select_member" on public.debtor_entries;
create policy "debtor_entries_select_member"
  on public.debtor_entries for select
  to authenticated
  using (private.is_store_member(store_id));

drop policy if exists "debtor_entries_insert_member" on public.debtor_entries;
create policy "debtor_entries_insert_member"
  on public.debtor_entries for insert
  to authenticated
  with check (private.is_store_member(store_id));

drop policy if exists "debtor_entries_update_member" on public.debtor_entries;
create policy "debtor_entries_update_member"
  on public.debtor_entries for update
  to authenticated
  using (private.is_store_member(store_id))
  with check (private.is_store_member(store_id));

drop policy if exists "debtor_entries_delete_member" on public.debtor_entries;
create policy "debtor_entries_delete_member"
  on public.debtor_entries for delete
  to authenticated
  using (private.is_store_member(store_id));

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'debtors'
  ) then
    alter publication supabase_realtime add table public.debtors;
  end if;

  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'debtor_entries'
  ) then
    alter publication supabase_realtime add table public.debtor_entries;
  end if;
end $$;
