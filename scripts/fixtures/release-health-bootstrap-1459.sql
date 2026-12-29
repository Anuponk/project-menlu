-- Tables of other lots that the health database does not carry (#1459).
create table if not exists lumen_commands.canonical_receipts(user_id uuid,operation_id text,request jsonb,outcome jsonb,recorded_at timestamptz not null default now());
create table if not exists lumen_commands.legacy_receipts(user_id uuid,operation_id text,request jsonb,outcome jsonb,recorded_at timestamptz not null default now());
