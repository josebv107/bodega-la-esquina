-- =============================================================================
-- Bodega La Esquina - Historial de Cuentas de Clientes (sales)
-- =============================================================================

create table if not exists public.sales (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  customer_name text,
  payment_method text not null default 'cash' check (
    payment_method in ('cash', 'yape_plin', 'credit')
  ),
  items jsonb not null default '[]'::jsonb check (jsonb_typeof(items) = 'array'),
  total numeric(10,2) not null check (total >= 0),
  amount_paid numeric(10,2) check (amount_paid is null or amount_paid >= 0),
  change_given numeric(10,2) check (change_given is null or change_given >= 0),
  notes text,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null
);

create index if not exists idx_sales_store_created_at
  on public.sales (store_id, created_at desc);

create index if not exists idx_sales_created_by
  on public.sales (created_by);

alter table public.sales enable row level security;

grant select, insert, update, delete on public.sales to authenticated;

drop policy if exists "sales_select_member" on public.sales;
create policy "sales_select_member"
  on public.sales for select
  to authenticated
  using (private.is_store_member(store_id));

drop policy if exists "sales_insert_member" on public.sales;
create policy "sales_insert_member"
  on public.sales for insert
  to authenticated
  with check (private.is_store_member(store_id));

drop policy if exists "sales_update_member" on public.sales;
create policy "sales_update_member"
  on public.sales for update
  to authenticated
  using (private.is_store_member(store_id))
  with check (private.is_store_member(store_id));

drop policy if exists "sales_delete_member" on public.sales;
create policy "sales_delete_member"
  on public.sales for delete
  to authenticated
  using (private.is_store_member(store_id));

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'sales'
  ) then
    alter publication supabase_realtime add table public.sales;
  end if;
end $$;
