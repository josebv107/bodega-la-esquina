alter table public.products
  add column if not exists price_tiers jsonb not null default '[]'::jsonb
  check (jsonb_typeof(price_tiers) = 'array');
