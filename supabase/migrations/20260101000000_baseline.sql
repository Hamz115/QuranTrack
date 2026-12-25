-- QuranTrack web baseline for an EMPTY Supabase database (PostgreSQL 15+).
-- Apply once as the database administrator, before creating users. Includes
-- session_clock. Do not replay the historical migrations on top of this file.
-- Requires Supabase auth.users, auth.uid(), anon and authenticated.
-- Expose public to PostgREST. Keep qt_private outside the exposed schemas.
begin;

create schema qt_private;
revoke all on schema qt_private from public, anon, authenticated;
grant usage on schema qt_private to authenticated;
grant usage on schema public to authenticated;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  name text not null,
  user_code text not null unique default ('USR-' || gen_random_uuid()::text),
  is_verified boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index profiles_email_lower_key on public.profiles (lower(email));

create table public.listener_reciters (
  id uuid primary key default gen_random_uuid(),
  listener_id uuid not null references public.profiles(id) on delete cascade,
  reciter_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (listener_id, reciter_id),
  check (listener_id <> reciter_id)
);
create index contacts_by_reciter on public.listener_reciters (reciter_id);

create table public.classes (
  id uuid primary key default gen_random_uuid(),
  listener_id uuid not null references public.profiles(id) on delete cascade,
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  date date not null,
  day text,
  notes text,
  performance text check (performance in ('Excellent','Very Good','Good','Needs Work')),
  is_published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  active_since timestamptz default now(),
  ended_at timestamptz,
  tracked_seconds bigint not null default 0 check (tracked_seconds >= 0),
  check (teacher_id = listener_id),
  check ((active_since is null) <> (ended_at is null))
);
create index classes_by_listener on public.classes (listener_id, date desc, created_at desc, id desc);

create table public.class_reciters (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  reciter_id uuid not null references public.profiles(id) on delete cascade,
  performance text check (performance in ('Excellent','Very Good','Good','Needs Work')),
  unique (class_id, reciter_id)
);
create index sessions_by_reciter on public.class_reciters (reciter_id, class_id);

create table public.assignments (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  -- NULL is shared. A personal portion must belong to a member of this session.
  reciter_id uuid references public.profiles(id) on delete cascade,
  type text not null check (type in ('hifz','sabqi','revision')),
  start_surah integer not null check (start_surah between 1 and 114),
  end_surah integer not null check (end_surah between start_surah and 114),
  start_ayah integer check (start_ayah between 1 and 286),
  end_ayah integer check (end_ayah between 1 and 286),
  created_at timestamptz not null default now(),
  foreign key (class_id, reciter_id) references public.class_reciters(class_id, reciter_id) on delete cascade,
  check (start_surah <> end_surah or start_ayah <= end_ayah)
);
create index portions_by_session on public.assignments (class_id, reciter_id);

-- The web client supplies reciter_id and location, never the listener.
-- A whole-word mark (NULL char_index) counts as a single distinct position.
create table public.mistakes (
  id uuid primary key default gen_random_uuid(),
  listener_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  reciter_id uuid not null references public.profiles(id) on delete cascade,
  surah_number integer not null check (surah_number between 1 and 114),
  ayah_number integer not null check (ayah_number between 1 and 286),
  word_index integer not null check (word_index >= 0),
  word_text text not null,
  char_index integer check (char_index >= 0),
  error_count integer not null default 1 check (error_count > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (listener_id <> reciter_id),
  unique nulls not distinct (listener_id, reciter_id, surah_number, ayah_number, word_index, char_index)
);
create index mistakes_by_reciter on public.mistakes (reciter_id, error_count desc);

-- Repeated occurrences in the same session are intentional.
create table public.mistake_occurrences (
  id uuid primary key default gen_random_uuid(),
  mistake_id uuid not null references public.mistakes(id) on delete cascade,
  class_id uuid not null references public.classes(id) on delete cascade,
  occurred_at timestamptz not null default now()
);
create index occurrences_by_mistake on public.mistake_occurrences (mistake_id, class_id);
create index occurrences_by_session on public.mistake_occurrences (class_id);

-- Auth controls identity and confirmed email. Profile edits only change the
-- displayed name, so confirmation and email changes must preserve that name.
create function qt_private.sync_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into public.profiles(id, email, name, is_verified)
    values (new.id, btrim(new.email),
      coalesce(nullif(btrim(new.raw_user_meta_data ->> 'name'), ''), split_part(new.email, '@', 1)),
      new.email_confirmed_at is not null);
  else
    update public.profiles set
      email = case when new.email_confirmed_at is not null then btrim(new.email) else email end,
      is_verified = new.email_confirmed_at is not null
    where id = new.id;
  end if;
  return new;
end;
$$;
create trigger qt_auth_profile after insert or update of email, email_confirmed_at on auth.users
  for each row execute function qt_private.sync_profile();

create function qt_private.touch_row() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end;
$$;
create trigger touch_profiles before update on public.profiles
  for each row execute function qt_private.touch_row();
create trigger touch_classes before update on public.classes
  for each row execute function qt_private.touch_row();
create trigger touch_mistakes before update on public.mistakes
  for each row execute function qt_private.touch_row();

-- Accept either historical owner column at creation, reject disagreements via
-- the equality constraint. Neither owner column is writable after creation.
create function qt_private.set_class_owner() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.listener_id := coalesce(new.listener_id, new.teacher_id);
  new.teacher_id := coalesce(new.teacher_id, new.listener_id);
  return new;
end;
$$;
create trigger set_class_owner before insert on public.classes
  for each row execute function qt_private.set_class_owner();

-- Restrict these policy helpers to the current caller. Owner execution breaks
-- the classes/membership and mistakes/occurrences RLS dependency cycles.
create function qt_private.is_participant(p_class uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.classes c
    join public.class_reciters cr on cr.class_id = c.id
    where c.id = p_class and c.is_published and cr.reciter_id = auth.uid()
  );
$$;

create function qt_private.has_visible_occurrence(p_mistake uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.mistakes m
    join public.mistake_occurrences o on o.mistake_id = m.id
    join public.classes c on c.id = o.class_id and c.listener_id = m.listener_id
    join public.class_reciters cr on cr.class_id = c.id and cr.reciter_id = m.reciter_id
    where m.id = p_mistake and m.reciter_id = auth.uid() and c.is_published
  );
$$;

-- Invoker sees only classes already allowed by RLS.
create function qt_private.owns_class(p_class uuid) returns boolean
language sql stable security invoker set search_path = '' as $$
  select exists (select 1 from public.classes where id = p_class and listener_id = auth.uid());
$$;

revoke execute on all functions in schema qt_private from public, anon, authenticated;
grant execute on function qt_private.is_participant(uuid), qt_private.has_visible_occurrence(uuid),
  qt_private.owns_class(uuid) to authenticated;

alter table public.profiles enable row level security;
alter table public.listener_reciters enable row level security;
alter table public.classes enable row level security;
alter table public.class_reciters enable row level security;
alter table public.assignments enable row level security;
alter table public.mistakes enable row level security;
alter table public.mistake_occurrences enable row level security;

-- Reset any Supabase default grants (including TRUNCATE and REFERENCES).
revoke all on public.profiles, public.listener_reciters, public.classes, public.class_reciters,
  public.assignments, public.mistakes, public.mistake_occurrences from public, anon, authenticated;
grant select on public.profiles, public.listener_reciters, public.classes, public.class_reciters,
  public.assignments, public.mistakes, public.mistake_occurrences to authenticated;
grant delete on public.listener_reciters, public.classes, public.class_reciters, public.assignments,
  public.mistakes, public.mistake_occurrences to authenticated;
grant update (name) on public.profiles to authenticated;
grant insert (listener_id, reciter_id) on public.listener_reciters to authenticated;
grant insert (listener_id, teacher_id, date, day, notes, is_published),
  update (notes, performance, is_published) on public.classes to authenticated;
grant insert (class_id, reciter_id), update (performance) on public.class_reciters to authenticated;
grant insert (class_id, reciter_id, type, start_surah, end_surah, start_ayah, end_ayah),
  update (type, start_surah, end_surah, start_ayah, end_ayah) on public.assignments to authenticated;
grant insert (reciter_id, surah_number, ayah_number, word_index, word_text, char_index, error_count),
  update (error_count) on public.mistakes to authenticated;
grant insert (mistake_id, class_id) on public.mistake_occurrences to authenticated;

-- A directed contact allows profile discovery only. It does not confer any
-- permission on sessions, assignments, mistakes or occurrences.
create policy read_profiles on public.profiles for select to authenticated using (
  id = auth.uid()
  or exists (select 1 from public.listener_reciters lr where
    (lr.listener_id = auth.uid() and lr.reciter_id = profiles.id)
    or (lr.reciter_id = auth.uid() and lr.listener_id = profiles.id))
  or exists (select 1 from public.class_reciters cr join public.classes c on c.id = cr.class_id
    where (c.listener_id = auth.uid() and cr.reciter_id = profiles.id)
       or (cr.reciter_id = auth.uid() and c.listener_id = profiles.id))
);
create policy edit_own_name on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy read_contacts on public.listener_reciters for select to authenticated
  using (listener_id = auth.uid() or reciter_id = auth.uid());
create policy add_contact on public.listener_reciters for insert to authenticated
  with check (listener_id = auth.uid());
create policy remove_contact on public.listener_reciters for delete to authenticated
  using (listener_id = auth.uid());

create policy own_sessions on public.classes for all to authenticated
  using (listener_id = auth.uid()) with check (listener_id = auth.uid() and teacher_id = auth.uid());
create policy read_sessions on public.classes for select to authenticated
  using (qt_private.is_participant(id));

create policy read_members on public.class_reciters for select to authenticated using (
  qt_private.owns_class(class_id) or (reciter_id = auth.uid() and qt_private.is_participant(class_id))
);
create policy add_member on public.class_reciters for insert to authenticated with check (
  qt_private.owns_class(class_id) and exists (
    select 1 from public.listener_reciters lr
    where lr.listener_id = auth.uid() and lr.reciter_id = class_reciters.reciter_id)
);
create policy rate_member on public.class_reciters for update to authenticated
  using (qt_private.owns_class(class_id)) with check (qt_private.owns_class(class_id));
create policy remove_member on public.class_reciters for delete to authenticated
  using (qt_private.owns_class(class_id));

create policy manage_portions on public.assignments for all to authenticated
  using (qt_private.owns_class(class_id)) with check (qt_private.owns_class(class_id));
create policy read_portions on public.assignments for select to authenticated
  using ((reciter_id is null or reciter_id = auth.uid()) and qt_private.is_participant(class_id));

-- The client inserts the aggregate before its occurrence. Require an existing
-- session for this pair, then validate the exact session on occurrence insert.
create policy read_marks on public.mistakes for select to authenticated using (
  listener_id = auth.uid() or (reciter_id = auth.uid() and qt_private.has_visible_occurrence(id))
);
create policy record_mark on public.mistakes for insert to authenticated with check (
  listener_id = auth.uid() and error_count = 1 and exists (
    select 1 from public.class_reciters cr
    where cr.reciter_id = mistakes.reciter_id and qt_private.owns_class(cr.class_id))
);
create policy count_marks on public.mistakes for update to authenticated
  using (listener_id = auth.uid()) with check (listener_id = auth.uid());
create policy remove_mark on public.mistakes for delete to authenticated
  using (listener_id = auth.uid());

create policy read_occurrences on public.mistake_occurrences for select to authenticated using (
  qt_private.owns_class(class_id) or (qt_private.is_participant(class_id) and exists (
    select 1 from public.mistakes m where m.id = mistake_id and m.reciter_id = auth.uid()))
);
create policy record_occurrence on public.mistake_occurrences for insert to authenticated with check (
  qt_private.owns_class(class_id) and exists (
    select 1 from public.mistakes m join public.class_reciters cr on cr.reciter_id = m.reciter_id
    where m.id = mistake_occurrences.mistake_id and m.listener_id = auth.uid()
      and cr.class_id = mistake_occurrences.class_id)
);
create policy remove_occurrence on public.mistake_occurrences for delete to authenticated
  using (qt_private.owns_class(class_id));

create function public.lookup_profile_by_email(p_email text)
returns table (id uuid, user_code text, name text, email text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.user_code, p.name, p.email
  from public.profiles p
  where auth.uid() is not null and p.id <> auth.uid()
    and lower(p.email) = lower(btrim(p_email));
$$;

-- Only this owner-checked RPC can write clock columns. A stale request or
-- a caller other than the listener gets NULL, as expected by changeSessionClock.
create function public.set_session_clock(p_session uuid, p_end boolean, p_expected_end timestamptz)
returns jsonb language sql security definer set search_path = '' as $$
  update public.classes as c set
    tracked_seconds = c.tracked_seconds + case when p_end then
      greatest(0, floor(extract(epoch from (statement_timestamp() - c.active_since)))::bigint) else 0 end,
    active_since = case when p_end then null else statement_timestamp() end,
    ended_at = case when p_end then statement_timestamp() else null end
  where c.id = p_session and c.listener_id = auth.uid()
    and c.ended_at is not distinct from p_expected_end
    and ((p_end and c.ended_at is null) or (not p_end and c.ended_at is not null))
  returning jsonb_build_object('active_since', c.active_since, 'ended_at', c.ended_at,
    'tracked_seconds', c.tracked_seconds, 'updated_at', c.updated_at);
$$;

revoke execute on function public.lookup_profile_by_email(text),
  public.set_session_clock(uuid, boolean, timestamptz) from public, anon, authenticated;
grant execute on function public.lookup_profile_by_email(text),
  public.set_session_clock(uuid, boolean, timestamptz) to authenticated;

notify pgrst, 'reload schema';
commit;
