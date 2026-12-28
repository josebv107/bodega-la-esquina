-- =============================================================================
-- Bodega La Esquina - Esquema Inicial Escalable (Hito 1)
-- Preparado para crecer hacia: Escaneo QR/Barras, Ventas diarias, Fiados/Deudores
-- =============================================================================

-- Esquema privado para funciones internas de autorización (no expuesto en Data API)
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

-- -----------------------------------------------------------------------------
-- 1. Tablas principales
-- -----------------------------------------------------------------------------

create table if not exists public.stores (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 120),
  currency text not null default 'PEN' check (char_length(currency) = 3),
  invite_code text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.store_members (
  store_id uuid not null references public.stores(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'staff' check (role in ('owner', 'staff')),
  created_at timestamptz not null default now(),
  primary key (store_id, user_id)
);

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 60),
  icon text not null default '📦',
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  unique (store_id, name)
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  category_id uuid references public.categories(id) on delete set null,
  name text not null check (char_length(trim(name)) between 1 and 140),
  brand_or_note text,
  sale_type text not null check (sale_type in ('unit', 'weight', 'pack')),
  display_unit text not null check (
    display_unit in ('unit', 'kg', 'half_kg', 'quarter_kg', '100g', 'pack')
  ),
  display_price numeric(10,2) not null check (display_price >= 0),
  price_per_kg numeric(10,2) check (price_per_kg is null or price_per_kg >= 0),
  barcode text,
  image_url text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

-- -----------------------------------------------------------------------------
-- 2. Índices de rendimiento (consultas rápidas + políticas RLS eficientes)
-- -----------------------------------------------------------------------------

create index if not exists idx_store_members_user_id
  on public.store_members (user_id);

create index if not exists idx_categories_store_sort
  on public.categories (store_id, sort_order, name);

create index if not exists idx_products_store_active_name
  on public.products (store_id, name)
  where is_active = true;

create index if not exists idx_products_store_category
  on public.products (store_id, category_id)
  where is_active = true;

create index if not exists idx_products_store_barcode
  on public.products (store_id, barcode)
  where barcode is not null and is_active = true;

-- -----------------------------------------------------------------------------
-- 3. Trigger para mantener updated_at y updated_by en products
-- -----------------------------------------------------------------------------

create or replace function public.handle_product_audit()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  if auth.uid() is not null then
    new.updated_by := auth.uid();
  end if;
  return new;
end;
$$;

drop trigger if exists trg_products_audit on public.products;
create trigger trg_products_audit
before insert or update on public.products
for each row execute function public.handle_product_audit();

-- -----------------------------------------------------------------------------
-- 4. Funciones auxiliares de autorización (esquema privado)
-- -----------------------------------------------------------------------------

create or replace function private.is_store_member(p_store_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.store_members sm
    where sm.store_id = p_store_id
      and sm.user_id = (select auth.uid())
  );
$$;

revoke all on function private.is_store_member(uuid) from public;
grant execute on function private.is_store_member(uuid) to authenticated;

create or replace function private.is_store_owner(p_store_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.store_members sm
    where sm.store_id = p_store_id
      and sm.user_id = (select auth.uid())
      and sm.role = 'owner'
  );
$$;

revoke all on function private.is_store_owner(uuid) from public;
grant execute on function private.is_store_owner(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 5. Row Level Security (RLS) en todas las tablas públicas
-- -----------------------------------------------------------------------------

alter table public.stores enable row level security;
alter table public.store_members enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;

-- Permisos explícitos para usuarios autenticados
grant select, insert, update, delete on public.stores to authenticated;
grant select, insert, update, delete on public.store_members to authenticated;
grant select, insert, update, delete on public.categories to authenticated;
grant select, insert, update, delete on public.products to authenticated;

-- Políticas: stores
drop policy if exists "stores_select_member" on public.stores;
create policy "stores_select_member"
  on public.stores for select
  to authenticated
  using (private.is_store_member(id));

drop policy if exists "stores_update_owner" on public.stores;
create policy "stores_update_owner"
  on public.stores for update
  to authenticated
  using (private.is_store_owner(id))
  with check (private.is_store_owner(id));

-- Políticas: store_members
drop policy if exists "store_members_select_member" on public.store_members;
create policy "store_members_select_member"
  on public.store_members for select
  to authenticated
  using (private.is_store_member(store_id));

drop policy if exists "store_members_delete_owner_or_self" on public.store_members;
create policy "store_members_delete_owner_or_self"
  on public.store_members for delete
  to authenticated
  using (
    user_id = (select auth.uid())
    or private.is_store_owner(store_id)
  );

-- Políticas: categories
drop policy if exists "categories_select_member" on public.categories;
create policy "categories_select_member"
  on public.categories for select
  to authenticated
  using (private.is_store_member(store_id));

drop policy if exists "categories_insert_member" on public.categories;
create policy "categories_insert_member"
  on public.categories for insert
  to authenticated
  with check (private.is_store_member(store_id));

drop policy if exists "categories_update_member" on public.categories;
create policy "categories_update_member"
  on public.categories for update
  to authenticated
  using (private.is_store_member(store_id))
  with check (private.is_store_member(store_id));

drop policy if exists "categories_delete_member" on public.categories;
create policy "categories_delete_member"
  on public.categories for delete
  to authenticated
  using (private.is_store_member(store_id));

-- Políticas: products
drop policy if exists "products_select_member" on public.products;
create policy "products_select_member"
  on public.products for select
  to authenticated
  using (private.is_store_member(store_id));

drop policy if exists "products_insert_member" on public.products;
create policy "products_insert_member"
  on public.products for insert
  to authenticated
  with check (private.is_store_member(store_id));

drop policy if exists "products_update_member" on public.products;
create policy "products_update_member"
  on public.products for update
  to authenticated
  using (private.is_store_member(store_id))
  with check (private.is_store_member(store_id));

drop policy if exists "products_delete_member" on public.products;
create policy "products_delete_member"
  on public.products for delete
  to authenticated
  using (private.is_store_member(store_id));

-- -----------------------------------------------------------------------------
-- 6. RPCs seguras para crear bodega y unirse por código de invitación
-- -----------------------------------------------------------------------------

create or replace function public.create_store_with_defaults(
  p_name text default 'Bodega La Esquina',
  p_with_samples boolean default true
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_store_id uuid;
  v_code text;
  v_cat_abarrotes uuid;
  v_cat_bebidas uuid;
  v_cat_embutidos uuid;
  v_cat_golosinas uuid;
begin
  if v_user_id is null then
    raise exception 'Debes iniciar sesión para crear una bodega.';
  end if;

  -- Código corto amigable (ej: ESQ-4821)
  v_code := 'ESQ-' || lpad(floor(random() * 10000)::int::text, 4, '0');
  while exists (select 1 from public.stores where invite_code = v_code) loop
    v_code := 'ESQ-' || lpad(floor(random() * 10000)::int::text, 4, '0');
  end loop;

  insert into public.stores (name, currency, invite_code)
  values (coalesce(nullif(trim(p_name), ''), 'Bodega La Esquina'), 'PEN', v_code)
  returning id into v_store_id;

  insert into public.store_members (store_id, user_id, role)
  values (v_store_id, v_user_id, 'owner');

  insert into public.categories (store_id, name, icon, sort_order)
  values (v_store_id, 'Abarrotes', '🌾', 1)
  returning id into v_cat_abarrotes;

  insert into public.categories (store_id, name, icon, sort_order)
  values (v_store_id, 'Bebidas', '🥤', 2)
  returning id into v_cat_bebidas;

  insert into public.categories (store_id, name, icon, sort_order)
  values (v_store_id, 'Embutidos y Lácteos', '🧀', 3)
  returning id into v_cat_embutidos;

  insert into public.categories (store_id, name, icon, sort_order)
  values (v_store_id, 'Golosinas', '🍪', 4)
  returning id into v_cat_golosinas;

  insert into public.categories (store_id, name, icon, sort_order)
  values
    (v_store_id, 'Limpieza', '🧼', 5),
    (v_store_id, 'Verduras y Frutas', '🥔', 6),
    (v_store_id, 'Panadería', '🥖', 7),
    (v_store_id, 'Otros', '📦', 8);

  if p_with_samples then
    insert into public.products (
      store_id, category_id, name, brand_or_note, sale_type, display_unit, display_price, price_per_kg
    ) values
      (v_store_id, v_cat_abarrotes, 'Azúcar rubia', 'A granel - saco', 'weight', 'kg', 4.00, 4.00),
      (v_store_id, v_cat_abarrotes, 'Arroz Superior', 'Saco verde (económico)', 'weight', 'kg', 4.50, 4.50),
      (v_store_id, v_cat_abarrotes, 'Arroz Extra Costeño', 'Saco rojo (graneado)', 'weight', 'kg', 5.20, 5.20),
      (v_store_id, v_cat_embutidos, 'Aceitunas botija', 'Vitrina - con pepa', 'weight', 'quarter_kg', 6.00, 24.00),
      (v_store_id, v_cat_embutidos, 'Leche evaporada Gloria', 'Lata azul grande 395g', 'unit', 'unit', 4.50, null),
      (v_store_id, v_cat_bebidas, 'Inca Kola 500 ml', 'Personal helada', 'unit', 'unit', 3.00, null),
      (v_store_id, v_cat_abarrotes, 'Filete de atún Florida', 'Lata clásica', 'unit', 'unit', 6.00, null),
      (v_store_id, v_cat_golosinas, 'Galleta Soda Field', 'Paquete individual', 'unit', 'unit', 1.00, null);
  end if;

  return v_store_id;
end;
$$;

revoke all on function public.create_store_with_defaults(text, boolean) from public;
grant execute on function public.create_store_with_defaults(text, boolean) to authenticated;

create or replace function public.join_store_by_invite_code(p_invite_code text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_store_id uuid;
begin
  if v_user_id is null then
    raise exception 'Debes iniciar sesión para unirte a una bodega.';
  end if;

  select id into v_store_id
  from public.stores
  where upper(invite_code) = upper(trim(p_invite_code))
  limit 1;

  if v_store_id is null then
    raise exception 'Código de bodega no encontrado. Verifica el código en Ajustes.';
  end if;

  insert into public.store_members (store_id, user_id, role)
  values (v_store_id, v_user_id, 'staff')
  on conflict (store_id, user_id) do nothing;

  return v_store_id;
end;
$$;

revoke all on function public.join_store_by_invite_code(text) from public;
grant execute on function public.join_store_by_invite_code(text) to authenticated;

-- -----------------------------------------------------------------------------
-- 7. Realtime para sincronización instantánea entre celulares
-- -----------------------------------------------------------------------------

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'products'
  ) then
    alter publication supabase_realtime add table public.products;
  end if;

  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'categories'
  ) then
    alter publication supabase_realtime add table public.categories;
  end if;
end $$;
