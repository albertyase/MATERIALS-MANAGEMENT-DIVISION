-- MMD Assets: database setup for Supabase
-- Paste this whole file into Supabase -> SQL Editor -> New query -> Run.
-- It is safe to run again later (it replaces the functions and policies).

-- ============ tables ============
create table if not exists public.profiles (
  id        uuid primary key references auth.users(id) on delete cascade,
  username  text not null,
  name      text not null,
  role      text not null default 'viewer' check (role in ('admin','editor','viewer')),
  disabled  boolean not null default true,        -- new people wait for an admin to enable them
  seen      timestamptz,
  created   timestamptz not null default now()
);

alter table public.profiles add column if not exists reset_requested timestamptz;
drop index if exists public.profiles_username_lower;   -- people are now identified by email

create sequence if not exists public.docs_seq;
create table if not exists public.docs (
  c        text   not null,
  id       text   not null,
  data     jsonb,
  seq      bigint not null,
  deleted  boolean not null default false,
  primary key (c, id)
);
create index if not exists docs_seq_idx on public.docs (seq);

-- ============ helper functions ============
create or replace function public.auth_role() returns text
language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid() and not disabled
$$;

create or replace function public.jsonb_deep_merge(a jsonb, b jsonb) returns jsonb
language plpgsql immutable as $$
declare k text; r jsonb;
begin
  if jsonb_typeof(a) = 'object' and jsonb_typeof(b) = 'object' then
    r := a;
    for k in select jsonb_object_keys(b) loop
      if r ? k then
        r := jsonb_set(r, array[k], public.jsonb_deep_merge(r -> k, b -> k), false);
      else
        r := r || jsonb_build_object(k, b -> k);
      end if;
    end loop;
    return r;
  end if;
  return b;
end $$;

-- ============ writing documents (the only way to change data) ============
create or replace function public.doc_write(p_op text, p_c text, p_id text, p_data jsonb default '{}'::jsonb)
returns bigint
language plpgsql security definer set search_path = public as $$
declare r text; s bigint; prev jsonb;
begin
  r := public.auth_role();
  if r is null then raise exception 'Your account is not active.' using errcode = '42501'; end if;
  if r = 'viewer' then raise exception 'You have view-only access.' using errcode = '42501'; end if;
  if p_c not in ('chunks','people','log','settings') then raise exception 'Bad collection.'; end if;
  if p_id !~ '^[A-Za-z0-9_:.@+~-]{1,200}$' then raise exception 'Bad id.'; end if;
  if p_op not in ('set','merge','delete') then raise exception 'Bad operation.'; end if;
  if p_op <> 'delete' and jsonb_typeof(p_data) <> 'object' then raise exception 'Bad data.'; end if;
  if p_c = 'settings' and r <> 'admin' then
    raise exception 'Only an admin can change settings.' using errcode = '42501';
  end if;
  if r <> 'admin' then
    if p_op = 'delete' then raise exception 'Only an admin can delete.' using errcode = '42501'; end if;
    if p_c = 'chunks' and jsonb_path_exists(p_data, '$.a.*.deleted ? (@ == true)') then
      raise exception 'Only an admin can delete assets.' using errcode = '42501';
    end if;
  end if;

  perform pg_advisory_xact_lock(hashtext(p_c || '/' || p_id));
  s := nextval('public.docs_seq');

  if p_op = 'delete' then
    insert into public.docs(c, id, data, seq, deleted) values (p_c, p_id, null, s, true)
    on conflict (c, id) do update set data = null, seq = s, deleted = true;
  elsif p_op = 'merge' then
    select data into prev from public.docs where c = p_c and id = p_id and not deleted;
    insert into public.docs(c, id, data, seq, deleted)
      values (p_c, p_id, case when prev is null then p_data else public.jsonb_deep_merge(prev, p_data) end, s, false)
    on conflict (c, id) do update set data = excluded.data, seq = s, deleted = false;
  else
    insert into public.docs(c, id, data, seq, deleted) values (p_c, p_id, p_data, s, false)
    on conflict (c, id) do update set data = excluded.data, seq = s, deleted = false;
  end if;
  return s;
end $$;

-- ============ new accounts ============
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare n int; un text; nm text; nr text;
begin
  select count(*) into n from public.profiles;
  un := new.email;
  nm := coalesce(nullif(new.raw_user_meta_data ->> 'name', ''), un);
  select data ->> 'nr' into nr from public.docs where c = 'settings' and id = 'main' and not deleted;
  insert into public.profiles(id, username, name, role, disabled)
  values (new.id, un, nm,
          case when n = 0 then 'admin' when nr in ('editor','viewer') then nr else 'viewer' end,
          n > 0);                                   -- the very first account is the admin and is active
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============ protect the profiles table ============
create or replace function public.profiles_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare r text;
begin
  if auth.uid() is null then return new; end if;     -- SQL editor / dashboard: no restrictions
  r := public.auth_role();
  if r is distinct from 'admin' then
    if old.id <> auth.uid() then raise exception 'Not allowed.' using errcode = '42501'; end if;
    new.role := old.role; new.disabled := old.disabled; new.username := old.username;
    return new;
  end if;
  if new.id = auth.uid() and new.disabled then
    raise exception 'You cannot disable your own account.';
  end if;
  if old.role = 'admin' and not old.disabled and (new.role <> 'admin' or new.disabled)
     and (select count(*) from public.profiles where role = 'admin' and not disabled) <= 1 then
    raise exception 'There must be at least one admin.';
  end if;
  return new;
end $$;

drop trigger if exists profiles_guard_trg on public.profiles;
create trigger profiles_guard_trg before update on public.profiles
  for each row execute function public.profiles_guard();

-- ============ row level security ============
alter table public.profiles enable row level security;
alter table public.docs     enable row level security;

drop policy if exists "profiles read"   on public.profiles;
drop policy if exists "profiles update" on public.profiles;
drop policy if exists "docs read"       on public.docs;

-- everyone logged in can see their own profile; active people can see all profiles
create policy "profiles read" on public.profiles for select to authenticated
  using (id = auth.uid() or public.auth_role() is not null);
create policy "profiles update" on public.profiles for update to authenticated
  using (id = auth.uid() or public.auth_role() = 'admin')
  with check (id = auth.uid() or public.auth_role() = 'admin');
-- documents can be read by active people; they can only be changed through doc_write()
create policy "docs read" on public.docs for select to authenticated
  using (public.auth_role() is not null);

-- ============ permissions ============
revoke all on public.docs, public.profiles from anon, authenticated;
grant select on public.docs to authenticated;
grant select on public.profiles to authenticated;
grant update (name, seen, role, disabled) on public.profiles to authenticated;

revoke all on function public.doc_write(text, text, text, jsonb) from public, anon;
grant execute on function public.doc_write(text, text, text, jsonb) to authenticated;
revoke all on function public.auth_role() from public, anon;
grant execute on function public.auth_role() to authenticated;
revoke all on function public.jsonb_deep_merge(jsonb, jsonb) from public, anon;
grant execute on function public.jsonb_deep_merge(jsonb, jsonb) to authenticated;

-- ============ "Forgot password": lets someone ask an admin for a reset (no email needed) ============
create or replace function public.request_password_reset(p_username text) returns void
language sql security definer set search_path = public as $$
  update public.profiles set reset_requested = now()
  where lower(username) = lower(trim(p_username))
    and (reset_requested is null or reset_requested < now() - interval '1 minute');
$$;
revoke all on function public.request_password_reset(text) from public;
grant execute on function public.request_password_reset(text) to anon, authenticated;
