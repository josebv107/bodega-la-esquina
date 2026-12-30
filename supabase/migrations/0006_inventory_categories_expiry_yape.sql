-- =============================================================================
-- Bodega La Esquina V3:
-- - Stock y fecha de vencimiento por producto / variante
-- - RPC atómica decrement_product_stock (SECURITY INVOKER)
-- - Nuevas categorías: Cuidado Personal y Mascotas + reparación de categorías
-- - Notificaciones en tiempo real de Yape (yape_webhook_token + yape_notifications)
-- =============================================================================

-- 1. Columnas de stock y fecha de vencimiento en products
alter table public.products
  add column if not exists stock numeric(10,2) check (stock is null or stock >= 0),
  add column if not exists expiration_date date;

create index if not exists idx_products_store_expiration
  on public.products (store_id, expiration_date)
  where expiration_date is not null and is_active = true;

create index if not exists idx_products_store_stock
  on public.products (store_id, stock)
  where stock is not null and is_active = true;

-- 2. RPC atómica para descontar stock al registrar una venta
create or replace function public.decrement_product_stock(
  p_store_id uuid,
  p_items jsonb
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_item jsonb;
  v_prod_id uuid;
  v_delta numeric;
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    return;
  end if;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_prod_id := (v_item->>'product_id')::uuid;
    v_delta := coalesce((v_item->>'delta')::numeric, 0);
    if v_prod_id is not null and v_delta > 0 then
      update public.products
      set stock = greatest(0, round(stock - v_delta, 2))
      where id = v_prod_id
        and store_id = p_store_id
        and stock is not null;
    end if;
  end loop;
end;
$$;

revoke all on function public.decrement_product_stock(uuid, jsonb) from public, anon;
grant execute on function public.decrement_product_stock(uuid, jsonb) to authenticated;

-- 3. Sembrar nuevas categorías Cuidado Personal y Mascotas para todas las bodegas
insert into public.categories (store_id, name, icon, sort_order)
select s.id, 'Cuidado Personal', 'sparkles', 6
from public.stores s
on conflict (store_id, name) do nothing;

insert into public.categories (store_id, name, icon, sort_order)
select s.id, 'Mascotas', 'paw', 7
from public.stores s
on conflict (store_id, name) do nothing;

-- Actualizar RPC create_store_with_defaults para incluir Cuidado Personal y Mascotas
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
  values (v_store_id, 'Abarrotes', 'wheat', 1)
  returning id into v_cat_abarrotes;

  insert into public.categories (store_id, name, icon, sort_order)
  values (v_store_id, 'Bebidas', 'cup', 2)
  returning id into v_cat_bebidas;

  insert into public.categories (store_id, name, icon, sort_order)
  values (v_store_id, 'Embutidos y Lácteos', 'milk', 3)
  returning id into v_cat_embutidos;

  insert into public.categories (store_id, name, icon, sort_order)
  values (v_store_id, 'Golosinas', 'cookie', 4)
  returning id into v_cat_golosinas;

  insert into public.categories (store_id, name, icon, sort_order)
  values
    (v_store_id, 'Limpieza', 'spray', 5),
    (v_store_id, 'Cuidado Personal', 'sparkles', 6),
    (v_store_id, 'Mascotas', 'paw', 7),
    (v_store_id, 'Verduras y Frutas', 'apple', 8),
    (v_store_id, 'Panadería', 'croissant', 9),
    (v_store_id, 'Otros', 'package', 10);

  if p_with_samples then
    insert into public.products (
      store_id, category_id, name, brand_or_note, sale_type, display_unit, display_price, price_per_kg
    ) values
      (v_store_id, v_cat_abarrotes, 'Azúcar Rubia', 'A granel - saco', 'weight', 'kg', 4.00, 4.00),
      (v_store_id, v_cat_abarrotes, 'Arroz Superior', 'Saco verde (económico)', 'weight', 'kg', 4.50, 4.50),
      (v_store_id, v_cat_abarrotes, 'Arroz Extra Costeño', 'Saco rojo (graneado)', 'weight', 'kg', 5.20, 5.20),
      (v_store_id, v_cat_embutidos, 'Aceitunas Botija', 'Vitrina - con pepa', 'weight', 'quarter_kg', 6.00, 24.00),
      (v_store_id, v_cat_embutidos, 'Leche Evaporada Gloria', 'Lata azul grande 395g', 'unit', 'unit', 4.50, null),
      (v_store_id, v_cat_bebidas, 'Inca Kola 500 mL', 'Personal helada', 'unit', 'unit', 3.00, null),
      (v_store_id, v_cat_abarrotes, 'Filete de Atún Florida', 'Lata clásica', 'unit', 'unit', 6.00, null),
      (v_store_id, v_cat_golosinas, 'Galleta Soda Field', 'Paquete individual', 'unit', 'unit', 1.00, null);
  end if;

  return v_store_id;
end;
$$;

revoke all on function public.create_store_with_defaults(text, boolean) from public, anon;
grant execute on function public.create_store_with_defaults(text, boolean) to authenticated;

-- 4. Reparar clasificación de productos existentes por coincidencias exactas
update public.products p
set category_id = c.id
from public.categories c
where c.store_id = p.store_id
  and c.name = 'Cuidado Personal'
  and p.is_active = true
  and (
    p.name ilike 'Toallas Higiénicas%'
    or p.name ilike 'Shampoo Pantene%'
    or p.name ilike 'Jabón Heno%'
  );

update public.products p
set category_id = c.id
from public.categories c
where c.store_id = p.store_id
  and c.name = 'Mascotas'
  and p.is_active = true
  and (
    p.name ilike 'Comida perro%'
    or p.name ilike 'Comida gato%'
    or p.name ilike 'Shampoo Perro%'
  );

update public.products p
set category_id = c.id
from public.categories c
where c.store_id = p.store_id
  and c.name = 'Golosinas'
  and p.is_active = true
  and (
    p.name ilike 'Galleta%'
    or p.name ilike 'Gansito%'
    or p.name ilike 'Grageas%'
  );

update public.products p
set category_id = c.id
from public.categories c
where c.store_id = p.store_id
  and c.name = 'Abarrotes'
  and p.is_active = true
  and (
    p.name ilike 'Aceite %'
    or p.name ilike 'Aconcagua%'
    or p.name ilike 'Arveja%'
  );

update public.products p
set category_id = c.id
from public.categories c
where c.store_id = p.store_id
  and c.name = 'Embutidos y Lácteos'
  and p.is_active = true
  and (
    p.name ilike 'Aceituna%'
    or p.name ilike 'Mortadella%'
    or p.name ilike 'Huevos %'
  );

update public.products p
set category_id = c.id
from public.categories c
where c.store_id = p.store_id
  and c.name = 'Panadería'
  and p.is_active = true
  and p.name ilike 'Roscas%';

update public.products p
set category_id = c.id
from public.categories c
where c.store_id = p.store_id
  and c.name = 'Bebidas'
  and p.is_active = true
  and p.name ilike 'Bebida FlashLyte%';

-- 5. Alertas en tiempo real de Yape
alter table public.stores
  add column if not exists yape_webhook_token text not null
  default md5(random()::text || clock_timestamp()::text || gen_random_uuid()::text);

create unique index if not exists idx_stores_yape_webhook_token
  on public.stores (yape_webhook_token);

create table if not exists public.yape_notifications (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  sender_name text not null default 'Cliente Yape',
  amount numeric(10,2) not null check (amount >= 0),
  security_code text,
  raw_text text not null,
  source text not null default 'webhook' check (source in ('webhook', 'test', 'manual')),
  received_at timestamptz not null default now()
);

create index if not exists idx_yape_notifications_store_received
  on public.yape_notifications (store_id, received_at desc);

alter table public.yape_notifications enable row level security;
grant select, insert, delete on public.yape_notifications to authenticated;

drop policy if exists "yape_notifications_select_member" on public.yape_notifications;
create policy "yape_notifications_select_member"
  on public.yape_notifications for select
  to authenticated
  using (private.is_store_member(store_id));

drop policy if exists "yape_notifications_insert_member" on public.yape_notifications;
create policy "yape_notifications_insert_member"
  on public.yape_notifications for insert
  to authenticated
  with check (private.is_store_member(store_id));

drop policy if exists "yape_notifications_delete_member" on public.yape_notifications;
create policy "yape_notifications_delete_member"
  on public.yape_notifications for delete
  to authenticated
  using (private.is_store_member(store_id));

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'yape_notifications'
  ) then
    alter publication supabase_realtime add table public.yape_notifications;
  end if;
end $$;
