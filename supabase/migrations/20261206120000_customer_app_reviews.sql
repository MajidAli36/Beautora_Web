-- Customer-app reviews for services, app products, deals (+ POS sale-bound reviews)

create table if not exists public.customer_app_reviews (
  id uuid primary key default gen_random_uuid(),
  customer_app_id uuid not null references public.customer_apps (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  -- What was rated
  target_type text not null
    check (target_type in ('service', 'app_product', 'deal', 'pos_product')),
  target_id uuid not null,
  target_name text not null default '',
  rating smallint not null check (rating >= 1 and rating <= 5),
  comment text not null default '',
  status text not null default 'published'
    check (status in ('published', 'hidden', 'pending')),
  -- Authors / links
  app_customer_id uuid references public.customer_app_customers (id) on delete set null,
  crm_customer_id uuid references public.customers (id) on delete set null,
  sale_id uuid references public.sales (id) on delete set null,
  created_by uuid references auth.users (id) on delete set null,
  reviewer_name text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists customer_app_reviews_app_created_idx
  on public.customer_app_reviews (customer_app_id, created_at desc);

create index if not exists customer_app_reviews_target_idx
  on public.customer_app_reviews (customer_app_id, target_type, target_id, status);

create index if not exists customer_app_reviews_sale_idx
  on public.customer_app_reviews (sale_id)
  where sale_id is not null;

-- One review per author per target (app customer), when author is known
create unique index if not exists customer_app_reviews_app_customer_target_uidx
  on public.customer_app_reviews (customer_app_id, app_customer_id, target_type, target_id)
  where app_customer_id is not null;

-- One review per sale line target (POS collection)
create unique index if not exists customer_app_reviews_sale_target_uidx
  on public.customer_app_reviews (sale_id, target_type, target_id)
  where sale_id is not null;

create trigger customer_app_reviews_set_updated_at
  before update on public.customer_app_reviews
  for each row execute function public.set_updated_at();

alter table public.customer_app_reviews enable row level security;

create policy "org_members_select_customer_app_reviews"
  on public.customer_app_reviews for select to authenticated
  using (
    organization_id in (
      select om.organization_id from public.organization_members om
      where om.user_id = auth.uid()
    )
  );

create policy "org_staff_write_customer_app_reviews"
  on public.customer_app_reviews for all to authenticated
  using (
    organization_id in (
      select om.organization_id from public.organization_members om
      where om.user_id = auth.uid()
        and om.role in ('OWNER', 'ADMIN', 'RECEPTIONIST', 'STAFF')
    )
  )
  with check (
    organization_id in (
      select om.organization_id from public.organization_members om
      where om.user_id = auth.uid()
        and om.role in ('OWNER', 'ADMIN', 'RECEPTIONIST', 'STAFF')
    )
  );
