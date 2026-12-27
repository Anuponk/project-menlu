-- Production column missing from the small #947 bootstrap.
alter table lumen_commands.outbox_health add column if not exists updated_at timestamptz not null default now();
