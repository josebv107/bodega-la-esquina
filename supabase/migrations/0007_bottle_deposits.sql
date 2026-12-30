-- =============================================================================
-- Bodega La Esquina - Envases Retornables y Garantías por Devolver
-- =============================================================================

-- 1. Columna bottle_deposit en products (null = no retornable, ej. 1.00 o 2.00)
alter table public.products
  add column if not exists bottle_deposit numeric(10,2)
  check (bottle_deposit is null or bottle_deposit >= 0);

-- Pre-marcar botellas retornables ya existentes sin alterar precios ni códigos
update public.products
set bottle_deposit = 2.00
where is_active = true
  and bottle_deposit is null
  and name ilike '%retornable%';

update public.products
set bottle_deposit = 1.00
where is_active = true
  and bottle_deposit is null
  and name ilike '%vidrio%';

-- 2. Tabla de registro de garantías de envases por devolver al cliente
create table if not exists public.bottle_deposits (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  sale_id uuid references public.sales(id) on delete set null,
  product_id uuid references public.products(id) on delete set null,
  customer_name text not null default 'Cliente mostrador',
  product_name text not null check (char_length(trim(product_name)) between 1 and 180),
  quantity integer not null check (quantity >= 1),
  returned_quantity integer not null default 0 check (returned_quantity >= 0 and returned_quantity <= quantity),
  deposit_per_bottle numeric(10,2) not null check (deposit_per_bottle > 0),
  status text not null default 'pending' check (status in ('pending', 'returned')),
  notes text,
  created_at timestamptz not null default now(),
  returned_at timestamptz
);

create index if not exists idx_bottle_deposits_store_status
  on public.bottle_deposits (store_id, status, created_at desc);

create index if not exists idx_bottle_deposits_sale_id
  on public.bottle_deposits (sale_id);

create index if not exists idx_bottle_deposits_product_id
  on public.bottle_deposits (product_id);

alter table public.bottle_deposits enable row level security;
grant select, insert, update, delete on public.bottle_deposits to authenticated;

drop policy if exists "bottle_deposits_select_member" on public.bottle_deposits;
create policy "bottle_deposits_select_member"
  on public.bottle_deposits for select
  to authenticated
  using (private.is_store_member(store_id));

drop policy if exists "bottle_deposits_insert_member" on public.bottle_deposits;
create policy "bottle_deposits_insert_member"
  on public.bottle_deposits for insert
  to authenticated
  with check (private.is_store_member(store_id));

drop policy if exists "bottle_deposits_update_member" on public.bottle_deposits;
create policy "bottle_deposits_update_member"
  on public.bottle_deposits for update
  to authenticated
  using (private.is_store_member(store_id))
  with check (private.is_store_member(store_id));

drop policy if exists "bottle_deposits_delete_member" on public.bottle_deposits;
create policy "bottle_deposits_delete_member"
  on public.bottle_deposits for delete
  to authenticated
  using (private.is_store_member(store_id));

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'bottle_deposits'
  ) then
    alter publication supabase_realtime add table public.bottle_deposits;
  end if;
end $$;
