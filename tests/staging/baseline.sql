-- Dedicated throwaway PostgreSQL cluster only. Never run in Supabase.
create role anon;
create role authenticated;
create role service_role bypassrls;
create extension pgcrypto;
create table public.club_state(id text primary key,data jsonb,version bigint,updated_at timestamptz);
grant select,update on public.club_state to service_role;
