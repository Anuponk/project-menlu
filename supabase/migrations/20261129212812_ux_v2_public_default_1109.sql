-- #1109: ship the code with the public switch OFF. Changing this one flag
-- coordinates the interface default and the existing authenticated ranking gate.
begin;

-- Existing flags allow letters/underscores only. Permit this one versioned name
-- without admitting arbitrary digit-bearing flag names or changing any data.
alter table lumen_commands.feature_flags
  drop constraint if exists feature_flags_name_check;
alter table lumen_commands.feature_flags
  add constraint feature_flags_name_check
  check (name ~ '^[a-z_]{1,64}$' or name = 'ux_v2_public');

insert into lumen_commands.feature_flags(name, enabled)
values ('ux_v2_public', false)
on conflict (name) do nothing;

-- Public read-only configuration, not a grant. No table access, input, or account data.
create or replace function public.lumen_ux_v2_public()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from lumen_commands.feature_flags
    where name = 'ux_v2_public' and enabled
  );
$$;

revoke all on function public.lumen_ux_v2_public() from public, anon, authenticated;
grant execute on function public.lumen_ux_v2_public() to anon, authenticated;

-- Same signature for deployed beta clients and the existing ranking ACL.
-- Anonymous sessions can see the UI but cannot read the private ranking RPC.
create or replace function public.lumen_ux_v2_access()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null
    and coalesce(auth.jwt() ->> 'is_anonymous', 'false') = 'false'
    and (
      public.lumen_ux_v2_public()
      or (
        exists (
          select 1 from lumen_commands.feature_flags
          where name = 'ux_preview' and enabled
        )
        and lumen_commands.has_capability(auth.uid(), 'ux_v2_preview')
      )
    );
$$;

notify pgrst, 'reload schema';
commit;
