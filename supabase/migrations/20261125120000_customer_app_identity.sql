-- Human-friendly membership identity for customer app accounts.
-- user_code  → short sayable ID (e.g. HC-4K7M2N)
-- username   → unique handle from name (e.g. ayesha.khan, ayesha.khan2)
-- card_number → 16-digit loyalty card PAN (not a payment card)

alter table public.customer_app_customers
  add column if not exists user_code text,
  add column if not exists username text,
  add column if not exists card_number text;

comment on column public.customer_app_customers.user_code is
  'Public human-style member ID, unique per app (e.g. HC-4K7M2N).';
comment on column public.customer_app_customers.username is
  'Unique handle derived from name; suffix on collision (e.g. ayesha.khan2).';
comment on column public.customer_app_customers.card_number is
  '16-digit loyalty card number, unique per app. Not a payment PAN.';

create unique index if not exists customer_app_customers_user_code_unique
  on public.customer_app_customers (customer_app_id, user_code)
  where user_code is not null;

create unique index if not exists customer_app_customers_username_unique
  on public.customer_app_customers (customer_app_id, lower(username))
  where username is not null;

create unique index if not exists customer_app_customers_card_number_unique
  on public.customer_app_customers (customer_app_id, card_number)
  where card_number is not null;
