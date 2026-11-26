-- Track where a salon CRM customer originated, and support store-level
-- App vs In-house typing in POS / directory.
-- LINKED is derived at read time when customer_app_customers.salon_customer_id is set.

do $$ begin
  create type public.customer_origin as enum ('INHOUSE', 'APP', 'POS', 'ONLINE');
exception
  when duplicate_object then null;
end $$;

alter table public.customers
  add column if not exists customer_origin public.customer_origin not null default 'INHOUSE';

comment on column public.customers.customer_origin is
  'Where this CRM profile was first created: INHOUSE (SaaS), APP (mobile), POS, ONLINE booking.';

create index if not exists customers_org_origin_idx
  on public.customers (organization_id, customer_origin)
  where deleted_at is null;

create index if not exists customer_app_customers_org_active_idx
  on public.customer_app_customers (organization_id, is_active, created_at desc);

create index if not exists customer_app_customers_salon_link_idx
  on public.customer_app_customers (salon_customer_id)
  where salon_customer_id is not null;
