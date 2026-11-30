-- Suggested / default points amount for each point category (used when granting).
alter table public.customer_app_point_types
  add column if not exists default_points integer not null default 0
  check (default_points >= 0);

comment on column public.customer_app_point_types.default_points is
  'Suggested points when staff grants this category (editable in Customer app → Points).';
