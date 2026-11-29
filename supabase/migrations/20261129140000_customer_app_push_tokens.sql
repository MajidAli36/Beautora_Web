-- Expo push tokens for OS-level alerts when the customer app is backgrounded/closed

create table if not exists public.customer_app_push_tokens (
  id uuid primary key default gen_random_uuid(),
  customer_app_id uuid not null references public.customer_apps (id) on delete cascade,
  app_customer_id uuid references public.customer_app_customers (id) on delete set null,
  expo_push_token text not null,
  platform text,
  device_id text,
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (customer_app_id, expo_push_token)
);

create index if not exists customer_app_push_tokens_app_idx
  on public.customer_app_push_tokens (customer_app_id, last_seen_at desc);

create index if not exists customer_app_push_tokens_customer_idx
  on public.customer_app_push_tokens (app_customer_id)
  where app_customer_id is not null;

create trigger customer_app_push_tokens_set_updated_at
  before update on public.customer_app_push_tokens
  for each row execute function public.set_updated_at();

alter table public.customer_app_push_tokens enable row level security;

-- Salon admins can inspect tokens; inserts/updates happen via service role from Customer API
create policy "org_admins_select_customer_app_push_tokens"
  on public.customer_app_push_tokens for select to authenticated
  using (
    customer_app_id in (
      select ca.id
      from public.customer_apps ca
      join public.organization_members om on om.organization_id = ca.organization_id
      where om.user_id = auth.uid() and om.role in ('OWNER', 'ADMIN')
    )
  );

comment on table public.customer_app_push_tokens is
  'Expo push tokens for customer mobile OS notifications (products, deals, points, etc.).';
