-- Customer app PIN authentication (server-side).
-- Extends customer_app_customers; phone/email remain unverified until SMS/email OTP is added later.

alter table public.customer_app_customers
  add column if not exists pin_hash text,
  add column if not exists phone_verified boolean not null default false,
  add column if not exists email_verified boolean not null default false,
  add column if not exists account_status text not null default 'active'
    check (account_status in ('active', 'locked', 'disabled')),
  add column if not exists failed_pin_attempts integer not null default 0,
  add column if not exists pin_locked_until timestamptz,
  add column if not exists last_login_at timestamptz,
  add column if not exists pin_updated_at timestamptz;

comment on column public.customer_app_customers.pin_hash is
  'scrypt PIN hash (salt embedded). Never plaintext. Null = guest without registered PIN.';
comment on column public.customer_app_customers.phone_verified is
  'False until future SMS OTP verifies the phone. Registration alone does not verify.';
comment on column public.customer_app_customers.email_verified is
  'False until future email verification. Registration alone does not verify.';

-- Unique email per app when present (normalized lowercase stored by app layer)
create unique index if not exists customer_app_customers_email_unique
  on public.customer_app_customers (customer_app_id, lower(email))
  where email is not null and length(trim(email)) > 0;

-- Auth sessions (opaque bearer tokens; only token_hash is stored)
create table if not exists public.customer_app_sessions (
  id uuid primary key default gen_random_uuid(),
  customer_app_id uuid not null references public.customer_apps (id) on delete cascade,
  app_customer_id uuid not null references public.customer_app_customers (id) on delete cascade,
  token_hash text not null,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  last_used_at timestamptz not null default now(),
  constraint customer_app_sessions_token_hash_unique unique (token_hash)
);

create index if not exists customer_app_sessions_customer_idx
  on public.customer_app_sessions (app_customer_id, expires_at desc);

create index if not exists customer_app_sessions_app_idx
  on public.customer_app_sessions (customer_app_id, expires_at desc);

alter table public.customer_app_sessions enable row level security;

-- Salon staff can see session metadata for their org's app customers (no token plaintext exists)
create policy "members_select_app_sessions"
  on public.customer_app_sessions for select to authenticated
  using (
    exists (
      select 1
      from public.customer_app_customers c
      where c.id = app_customer_id
        and public.is_org_member(c.organization_id)
    )
  );

-- In-memory rate limits are primary; this table supports durable login attempt audit optionally
create table if not exists public.customer_app_auth_attempts (
  id uuid primary key default gen_random_uuid(),
  customer_app_id uuid not null references public.customer_apps (id) on delete cascade,
  identifier_key text not null,
  attempt_kind text not null check (attempt_kind in ('login', 'register', 'change_pin')),
  success boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists customer_app_auth_attempts_lookup_idx
  on public.customer_app_auth_attempts (customer_app_id, identifier_key, created_at desc);

alter table public.customer_app_auth_attempts enable row level security;
