-- Additive. No member rows are copied or changed by installation.
begin;
create schema renaissance;
revoke all on schema renaissance from public, anon, authenticated;
grant usage on schema renaissance to service_role;

-- V6 whole-record saves must never receive or replace V2-only staff hashes and tickets.
create table renaissance.private_state (
 singleton boolean primary key default true check(singleton),
 body jsonb not null
);
create table renaissance.snapshots (
 id uuid primary key, revision bigint not null, created timestamptz not null default now(),
 body jsonb not null, services jsonb not null
);
create table renaissance.activation (
  singleton boolean primary key default true check(singleton),
  revision bigint not null, approved_digest text not null, opened timestamptz default now()
);
create table renaissance.journal (
  id uuid primary key, revision bigint unique not null,
  created timestamptz not null default now(), actor text not null,
  operation text not null, scope text not null,
  fingerprint text, receipt jsonb
);
create table renaissance.lines (
  journal uuid not null references renaissance.journal,
  account text not null, cents bigint not null check (cents<>0),
  primary key (journal,account)
);
create index by_account on renaissance.lines(account) include (cents);
create index by_actor on renaissance.journal(actor,created desc);
create table renaissance.sessions (
  digest text primary key, identity_record jsonb not null,
  expires timestamptz not null default now()+interval '45 minutes'
);
create index by_expiry on renaissance.sessions(expires);
create table renaissance.events (
  id bigint generated always as identity primary key, created timestamptz not null default now(),
  actor text not null, event text not null, scope text not null
);
create index events_by_date on renaissance.events(created desc);
do $$
declare t text;
begin
 foreach t in array array['private_state','snapshots','activation','journal','lines','sessions','events'] loop
  execute format('alter table renaissance.%I enable row level security', t);
 end loop;
end $$;
grant select,insert on all tables in schema renaissance to service_role;
grant update on renaissance.private_state to service_role;
grant delete on renaissance.sessions to service_role;
grant usage on all sequences in schema renaissance to service_role;

-- V6 dollars must be exact cents. Reject corrupt/ambiguous data before posting.
create function renaissance.accounts(d jsonb)
returns table(account text, cents bigint) language plpgsql immutable
set search_path = pg_catalog as $$
declare m record; wallet text; n numeric;
begin
 if jsonb_typeof(d->'members') is distinct from 'object' then raise exception 'Missing roster'; end if;
 for m in select * from jsonb_each(d->'members') loop
  if m.key !~ '^(ACC)?[0-9]{1,15}$' then raise exception 'Review account format'; end if;
  foreach wallet in array array['checking','savings'] loop
   n := (m.value->>wallet)::numeric*100;
   if n is null or n<0 or n>9000000000000 or trunc(n)<>n then raise exception 'Review account balance'; end if;
   account := m.key||'/'||wallet;
   cents := n::bigint;
   return next;
  end loop;
 end loop;
end $$;

create function renaissance.preflight() returns jsonb language sql stable
set search_path = pg_catalog as $$
 select jsonb_build_object('revision',version,'members',count(*)/2,
  'checking',sum(cents) filter(where account like '%/checking'),
  'savings',sum(cents) filter(where account like '%/savings'),
  'digest',encode(sha256(convert_to(string_agg(account||'='||cents,',' order by account),'UTF8')),'hex'))
 from public.club_state s cross join lateral renaissance.accounts(s.data)
 where s.id='main' group by version
$$;

create function renaissance.post(batch uuid, previous jsonb, current_data jsonb)
returns void language plpgsql set search_path = pg_catalog as $$
begin
 with changes as (
   select account,coalesce(n.cents,0)-coalesce(o.cents,0) delta
   from renaissance.accounts(previous) o full join renaissance.accounts(current_data) n using(account)
 )
 insert into renaissance.lines(journal,account,cents)
 select batch,account,delta from changes where delta<>0
 union all select batch,'@school/clearing',-sum(delta) from changes having sum(delta)<>0;
 if (select sum(cents) from renaissance.lines where journal=batch)<>0 then
   raise exception 'Unbalanced posting';
 end if;
end $$;

-- Owner runs separately after comparing every account with a trusted backup.
create function renaissance.activate(expected jsonb) returns void language plpgsql
set search_path = pg_catalog as $$
declare s public.club_state%rowtype; batch uuid:=gen_random_uuid();
begin
 select * into strict s from public.club_state where id='main' for update;
 if expected is null or expected is distinct from renaissance.preflight() or
    s.data->>'securityVersion' is distinct from '6' or
    exists (select from jsonb_each(s.data->'members') where nullif(value->>'pinHash','') is null or value ? 'pin')
 then raise exception 'Opening verification failed'; end if;
 if s.data ? 'v2' then raise exception 'Unexpected V2 data in legacy record'; end if;
 insert into renaissance.private_state(body) values('{}');
 insert into renaissance.snapshots(id,revision,body,services) values(batch,s.version,s.data,'{}');
 insert into renaissance.activation(revision,approved_digest) values(s.version,expected->>'digest');
 insert into renaissance.journal(id,revision,actor,operation,scope)
 values(batch,s.version,'owner','opening','all');
 perform renaissance.post(batch,'{"members":{}}',s.data);
end $$;

create function renaissance.capture() returns trigger language plpgsql
set search_path = pg_catalog as $$
declare ctx jsonb; batch uuid;
begin
 if old.id<>'main' or not exists(select from renaissance.activation) then return new; end if;
 if new.data ? 'v2' or new.id<>old.id or new.version<>old.version+1 then raise exception 'Expected next revision'; end if;
 ctx:=nullif(current_setting('renaissance.request',true),'')::jsonb;
 batch:=coalesce((ctx->>'id')::uuid,gen_random_uuid());
 insert into renaissance.journal(id,revision,actor,operation,scope,fingerprint,receipt)
 values(batch,new.version,coalesce(ctx->>'actor','v6'),coalesce(ctx->>'op','legacy'),
        coalesce(ctx->>'scope','all'),ctx->>'fp',ctx->'receipt');
 perform renaissance.post(batch,old.data,new.data);
 return new;
end $$;
create trigger renaissance_capture after update on public.club_state
 for each row execute function renaissance.capture();

create function renaissance.checks() returns jsonb language sql stable
set search_path = pg_catalog as $$
 with actual as (
 select a.* from public.club_state s cross join lateral renaissance.accounts(s.data) a where s.id='main'
 ), expected as (
 select account,sum(cents) cents from renaissance.lines where account<>'@school/clearing' group by account
 )
 select jsonb_build_object(
 'imbalances',(select count(*) from (select journal from renaissance.lines group by journal having sum(cents)<>0) q),
 'mismatches',(select coalesce(jsonb_agg(account),'[]') from actual a full join expected e using(account)
 where coalesce(e.cents,0)<>coalesce(a.cents,0)),
 'entries',(select count(*) from renaissance.journal),
 'active',exists(select from renaissance.activation))
$$;

-- Only the trusted server can submit mutations. Authenticate again inside the write lock.
create function public.renaissance_server(task text, p jsonb)
returns jsonb language plpgsql security invoker set search_path=pg_catalog as $$
declare s public.club_state%rowtype; ident jsonb; j renaissance.journal%rowtype; ctx jsonb:=p->'context';
begin
 if task='event' then
   insert into renaissance.events(actor,event,scope) values(p->>'actor',p->>'event',p->>'scope');
   return 'true';
 elsif task='revoke' then
   delete from renaissance.sessions where digest=p->>'digest' or expires<=now();
   return 'true';
 elsif task='health' then
   return renaissance.checks() || jsonb_build_object(
    'snapshots',(select coalesce(jsonb_agg(e),'[]') from (select id,revision,created from renaissance.snapshots order by created desc limit 30)e),
    'sessions',(select coalesce(jsonb_agg(jsonb_build_object('id',identity_record->>'id','actor',identity_record->>'actor','expires',expires)),'[]')
                from renaissance.sessions where expires>now()),
    'events',(select coalesce(jsonb_agg(e),'[]') from (select * from renaissance.events order by created desc limit 100)e),
    'journal',(select coalesce(jsonb_agg(e),'[]') from (select id,revision,operation,actor,scope,created from renaissance.journal order by revision desc limit 150)e)
   );
 end if;
 if task in ('commit','start','billing') then
   select * into strict s from public.club_state where id='main' for update;
 else
   select b.id,b.data||jsonb_build_object('v2',v.body),b.version,b.updated_at into strict s
   from public.club_state b cross join renaissance.private_state v where b.id='main';
 end if;
 if not exists(select from renaissance.activation) then raise exception 'Opening review pending'; end if;
 if task='start' then
   if s.version<>(p->>'revision')::bigint then return '{"conflict":true}'; end if;
   delete from renaissance.sessions where expires<=now();
   insert into renaissance.sessions(digest,identity_record) values(p->>'digest',p->'identity');
   return 'true';
 end if;
 select identity_record into ident from renaissance.sessions where digest=p->>'digest' and expires>clock_timestamp();
 if task='read' then
   return jsonb_build_object('identity',ident,'revision',s.version,'data',s.data);
 end if;
 if task='billing' then
  if ctx->>'op' is distinct from 'payDue' then raise exception 'Expected billing job'; end if;
  ident:=jsonb_build_object('actor','system:billing','campus',ctx->>'scope','role','billing');
 end if;
 if ident is null then return '{"expired":true}'; end if;
 if task in ('commit','billing') then
  if ctx->>'actor' is distinct from ident->>'actor' or ctx->>'scope' is distinct from ident->>'campus' then raise exception 'Session mismatch'; end if;
  select * into j from renaissance.journal where id=(ctx->>'id')::uuid;
  if found then
    if j.actor<>ctx->>'actor' or j.fingerprint is distinct from ctx->>'fp' then return '{"reuse":true}'; end if;
    return jsonb_build_object('receipt',j.receipt,'repeated',true);
  end if;
  if s.version<>(p->>'revision')::bigint then return '{"conflict":true}'; end if;
  perform set_config('renaissance.request',ctx::text,true);
  if ctx->>'op'='snapshot' then
    if ident->>'role'<>'dev' then raise exception 'Owner only'; end if;
    insert into renaissance.snapshots(id,revision,body,services)
      select (ctx->>'id')::uuid,s.version,s.data,body from renaissance.private_state;
  end if;
  update renaissance.private_state set body=p->'data'->'v2' where body is distinct from p->'data'->'v2';
  update public.club_state set version=version+1, data=(p->'data')-'v2',updated_at=now() where id='main';
  perform set_config('renaissance.request','',true);
  delete from renaissance.sessions where identity_record->>'id'=p->>'endSession'
    or identity_record->>'actor'=p->>'endActor';
  return jsonb_build_object('receipt',ctx->'receipt');
 elsif task='lookup' then
  select * into j from renaissance.journal where id=(p->>'id')::uuid;
  if not found then return 'null'; end if;
  if j.actor is distinct from ident->>'actor' or j.fingerprint is distinct from p->>'fp' then return '{"reuse":true}'; end if;
  return jsonb_build_object('receipt',j.receipt,'repeated',true);
 end if;
 raise exception 'Unsupported task';
end $$;

revoke all on all functions in schema renaissance from public,anon,authenticated;
grant execute on function renaissance.accounts(jsonb),renaissance.post(uuid,jsonb,jsonb),renaissance.checks(),renaissance.capture() to service_role;
revoke all on function public.renaissance_server(text,jsonb) from public,anon,authenticated;
grant execute on function public.renaissance_server(text,jsonb) to service_role;
commit;
