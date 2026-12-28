revoke execute on function public.create_store_with_defaults(text, boolean) from anon;
revoke execute on function public.join_store_by_invite_code(text) from anon;
revoke execute on function public.handle_product_audit() from anon, public;

create index if not exists idx_products_category_id
  on public.products (category_id);

create index if not exists idx_products_updated_by
  on public.products (updated_by);
