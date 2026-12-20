-- #1383 · The report table as the activity queue sees it, with one report received
-- before the migration (it must never be mailed). Runs after the #950 fixture.
create table if not exists lumen.feedback(
 id bigint generated always as identity primary key,
 user_id uuid, anonymous_id text,
 kind text not null check (kind in ('bug','rule','difficulty','other','question','idea')),
 message text, context jsonb, client_ref text unique,
 status text not null default 'new', created_at timestamptz default now()
);
insert into lumen.feedback(anonymous_id,kind,message,client_ref)
values ('anon-before-1383','bug','reported before the alert existed','before-1383');
