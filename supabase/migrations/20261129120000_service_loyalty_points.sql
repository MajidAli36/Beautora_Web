-- Per-service loyalty points override (null = use generic booking bonus from loyalty rules)
alter table public.services
  add column if not exists loyalty_points integer
    check (loyalty_points is null or loyalty_points >= 0);

comment on column public.services.loyalty_points is
  'Optional Virtual Card points awarded when this service is sold. Null = use customer_app_loyalty_rules.points_per_completed_booking base.';
