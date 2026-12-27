-- VNG Meet — Supabase schema.
-- Chạy trong Supabase → SQL Editor (hoặc supabase db push nếu dùng CLI).

-- Refresh token Graph cho mỗi user. Không tạo policy → RLS chặn mọi client;
-- chỉ service_role (backend) đọc/ghi được. Lưu dạng mã hoá Fernet ("fernet:..."),
-- xem migrate_provider_tokens_encrypted.sql.
create table if not exists provider_tokens (
  user_id uuid primary key references auth.users on delete cascade,
  refresh_token text not null,
  updated_at timestamptz default now(),
  constraint provider_tokens_refresh_token_encrypted check (refresh_token like 'fernet:%')
);
alter table provider_tokens enable row level security;

-- Mirror user profile lấy từ Supabase/Azure auth claim hoặc manual Graph token.
-- Client chỉ đọc được profile của chính mình; backend service_role ghi/upsert.
create table if not exists user_profiles (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users on delete cascade,
  email text not null,
  email_username text generated always as (split_part(email, '@', 1)) stored,
  office text,
  floor text,
  building text,
  preferred_rooms text[] not null default '{}',
  active_booking boolean not null default false,
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint user_profiles_email_has_at check (position('@' in email) > 1)
);
-- Mobile phone from Graph `mobilePhone`, stored in local VN format (+84 trimmed to 0).
alter table user_profiles add column if not exists phone text;
-- Zalo Mini App app-scoped userId (from getUserID / webhook payload). Recorded at
-- /api/auth/zalo so the "user.revoke.consent" webhook can locate and purge this
-- user's data. See migrate_zalo_user_data_revoke.sql.
alter table user_profiles add column if not exists zalo_user_id text;
create index if not exists idx_user_profiles_zalo_user_id
  on user_profiles (zalo_user_id)
  where zalo_user_id is not null;
alter table user_profiles add column if not exists office text;
alter table user_profiles add column if not exists floor text;
alter table user_profiles add column if not exists building text;
alter table user_profiles add column if not exists preferred_rooms text[] not null default '{}';
alter table user_profiles add column if not exists active_booking boolean not null default false;
alter table user_profiles alter column active_booking set default false;
update user_profiles set active_booking = false where active_booking is null;
alter table user_profiles alter column active_booking set not null;
-- When true, the chatbot books a room immediately after the user picks one,
-- skipping the in-chat confirmation card. Opt-in via the card's checkbox.
alter table user_profiles add column if not exists book_without_confirmation boolean not null default false;
alter table user_profiles alter column book_without_confirmation set default false;
update user_profiles set book_without_confirmation = false where book_without_confirmation is null;
alter table user_profiles alter column book_without_confirmation set not null;
-- UI theme preference: 'system' follows the OS setting, 'light' / 'dark' force a mode.
alter table user_profiles add column if not exists theme text not null default 'system';
alter table user_profiles alter column theme set default 'system';
update user_profiles set theme = 'system' where theme is null;
alter table user_profiles
  add constraint user_profiles_theme_check check (theme in ('system', 'light', 'dark')) not valid;
-- UI language preference: 'en' English, 'vi' Vietnamese. Defaults to 'vi'.
alter table user_profiles add column if not exists language text not null default 'vi';
alter table user_profiles alter column language set default 'vi';
update user_profiles set language = 'vi' where language is null;
alter table user_profiles alter column language set not null;
alter table user_profiles
  add constraint user_profiles_language_check check (language in ('en', 'vi')) not valid;
-- Access role. 'admin' sees the full assistant reply (including <think> blocks),
-- 'user' has them hidden in the UI. Role is managed by service_role only; the
-- client read policy below never lets a user change their own role.
-- Lunch break end ("giờ nghỉ trưa"): lunch runs 12:00 -> this time. Room Scout's
-- "Bỏ qua giờ nghỉ trưa" blocks that window. See migrate_user_profile_lunch_break.sql.
alter table user_profiles add column if not exists lunch_break_end text not null default '13:30';
alter table user_profiles alter column lunch_break_end set default '13:30';
update user_profiles set lunch_break_end = '13:30' where lunch_break_end is null;
alter table user_profiles
  add constraint user_profiles_lunch_break_end_check
  check (lunch_break_end in ('13:00', '13:30')) not valid;
alter table user_profiles add column if not exists role text not null default 'user';
alter table user_profiles alter column role set default 'user';
update user_profiles set role = 'user' where role is null;
alter table user_profiles alter column role set not null;
alter table user_profiles
  add constraint user_profiles_role_check check (role in ('admin', 'user')) not valid;
create unique index if not exists user_profiles_email_lower_key
  on user_profiles (lower(email));
create unique index if not exists user_profiles_email_key
  on user_profiles (email);
alter table user_profiles enable row level security;
create policy "users can read own profile" on user_profiles
  for select to authenticated using ((select auth.uid()) = auth_user_id);

-- Lookup options for the onboarding user profile form. Read through backend
-- service_role so the frontend always gets the current DB-managed list.
create table if not exists user_profile_field_options (
  field text not null,
  value text not null,
  label text not null,
  parent_field text,
  parent_value text,
  display_order integer not null default 0,
  enabled boolean not null default true,
  primary key (field, value),
  constraint user_profile_field_options_field_check
    check (field in ('office', 'floor', 'building')),
  constraint user_profile_field_options_parent_check
    check (
      (parent_field is null and parent_value is null)
      or (parent_field = 'office' and parent_value is not null)
    )
);
alter table user_profile_field_options enable row level security;
insert into user_profile_field_options
  (field, value, label, parent_field, parent_value, display_order)
values
  ('office', 'campus', 'Campus', null, null, 10),
  ('office', 'sala', 'Sala', null, null, 20),
  ('office', 'tnr', 'TNR', null, null, 30),
  ('floor', '1', '1', 'office', 'campus', 10),
  ('floor', '2', '2', 'office', 'campus', 20),
  ('floor', '3', '3', 'office', 'campus', 30),
  ('floor', '4', '4', 'office', 'campus', 40),
  ('building', 'V1', 'V1 (VNGGames, Zalo, GreenNode)', 'office', 'campus', 10),
  ('building', 'V2', 'V2 (Zalopay)', 'office', 'campus', 20)
on conflict (field, value) do update set
  label = excluded.label,
  parent_field = excluded.parent_field,
  parent_value = excluded.parent_value,
  display_order = excluded.display_order,
  enabled = true;

-- Chat thread lưu theo user_profiles.id. Chỉ backend (service_role) ghi; client chỉ
-- có policy đọc thread của chính mình. Xem migrate_security_rls_hardening.sql.
create table if not exists thread (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references user_profiles(id) on delete cascade,
  title text,
  -- Tóm tắt yêu cầu của thread để nạp thay cho lịch sử cũ (tiết kiệm token) và
  -- tự sinh tên thread. intent ∈ book/schedule/scout/update/delete/info.
  intent text,
  booking_date date,
  start_time text,
  end_time text,
  duration_minutes integer,
  -- true khi user tự đổi tên thread → auto-title không đè lên nữa.
  title_custom boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_thread_user_updated_at
  on thread (user_id, updated_at desc);
alter table thread enable row level security;
create policy "users can read own threads" on thread
  for select to authenticated
  using (
    exists (
      select 1
      from user_profiles
      where user_profiles.id = thread.user_id
        and user_profiles.auth_user_id = (select auth.uid())
    )
  );

-- Messages thuộc thread, có người gửi/người nhận đều trỏ về user_profiles.id.
create table if not exists messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references thread(id) on delete cascade,
  from_user_id uuid not null references user_profiles(id) on delete cascade,
  to_user_id uuid not null references user_profiles(id) on delete cascade,
  content text not null,
  metadata jsonb not null default '{}'::jsonb,
  feedback text check (feedback in ('positive', 'negative')),
  created_at timestamptz not null default now(),
  constraint messages_content_not_blank check (length(btrim(content)) > 0)
);
create index if not exists idx_messages_thread_created_at
  on messages (thread_id, created_at);
create index if not exists idx_messages_from_user_created_at
  on messages (from_user_id, created_at desc);
create index if not exists idx_messages_to_user_created_at
  on messages (to_user_id, created_at desc);
alter table messages enable row level security;
create policy "users can read own thread messages" on messages
  for select to authenticated
  using (
    exists (
      select 1
      from thread
      join user_profiles on user_profiles.id = thread.user_id
      where thread.id = messages.thread_id
        and user_profiles.auth_user_id = (select auth.uid())
    )
  );

-- Mirror metadata booking (event thật vẫn nằm ở Microsoft calendar).
create table if not exists bookings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users on delete cascade,
  room_email text not null,
  room_name text,
  date date not null,
  start_time text,
  end_time text,
  subject text,
  graph_event_id text,
  web_link text,
  created_at timestamptz default now()
);
alter table bookings enable row level security;
create policy "own bookings" on bookings
  for select using (auth.uid() = user_id);

-- Log kết quả đặt phòng theo user profile. Ghi qua backend service_role; client chưa đọc/ghi trực tiếp.
create table if not exists user_activity (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references user_profiles(id) on delete cascade,
  auth_user_id uuid references auth.users on delete set null,
  graph_access_token text,
  room_email text not null,
  room_name text,
  date date not null,
  start_time text not null,
  end_time text not null,
  booking_type text not null,
  method text not null,
  subject text,
  attendees text[] not null default '{}',
  body text,
  status text not null,
  error_message text,
  note text,
  graph_event_id text,
  web_link text,
  processed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint user_activity_booking_type_check check (booking_type in ('instant', 'scheduled', 'scout')),
  constraint user_activity_method_check check (method in ('manual', 'chatbot')),
  constraint user_activity_status_check check (
    status in ('ok', 'failed', 'pending', 'canceled', 'success', 'ongoing', 'finished')
  )
);
alter table user_activity add column if not exists auth_user_id uuid references auth.users on delete set null;
alter table user_activity add column if not exists graph_access_token text;
comment on column user_activity.graph_access_token is
  'Encrypted Graph access token for pending scheduled bookings created via the '
  'paste-token flow (auth_user_id is null). Values must use fernet:<ciphertext>. '
  'NULL for Microsoft OAuth rows: the scheduler mints a fresh token for that user '
  'from provider_tokens / graph_token_pool when the booking fires.';
alter table user_activity add column if not exists subject text;
alter table user_activity add column if not exists attendees text[] not null default '{}';
alter table user_activity add column if not exists body text;
alter table user_activity add column if not exists graph_event_id text;
alter table user_activity add column if not exists web_link text;
alter table user_activity add column if not exists processed_at timestamptz;
alter table user_activity add column if not exists note text;
comment on column user_activity.note is
  'Backend-only diagnostic breadcrumb for the room-usage lifecycle (see '
  'availability._reconcile_room_usage). Machine-readable English codes, never '
  'shown in the UI: canceled_outlook | room_auto_canceled | canceled_by_user | '
  'canceled_unverified | "finished_at HH:MM" | "finished_unverified HH:MM".';
alter table user_activity alter column attendees set default '{}';
update user_activity set attendees = '{}' where attendees is null;
alter table user_activity alter column attendees set not null;
alter table user_activity
  drop constraint if exists user_activity_booking_type_check;
update user_activity
set booking_type = 'scheduled'
where booking_type = 'schedule';
alter table user_activity
  add constraint user_activity_booking_type_check check (booking_type in ('instant', 'scheduled', 'scout'));
alter table user_activity
  drop constraint if exists user_activity_status_check;
alter table user_activity
  add constraint user_activity_status_check check (
    status in ('ok', 'failed', 'pending', 'canceled', 'success', 'ongoing', 'finished')
  );
create index if not exists idx_user_activity_user_created_at
  on user_activity (user_id, created_at desc);
create index if not exists idx_user_activity_scheduled_pending
  on user_activity (status, date, created_at)
  where booking_type = 'scheduled';
-- The one-minute room-usage reconcile scans exactly this: rows the room accepted
-- (or that are running) inside the availability window. Partial so it stays tiny —
-- rows leave it as soon as they reach a terminal status.
create index if not exists idx_user_activity_room_usage
  on user_activity (date, status)
  where status in ('success', 'ongoing');
alter table user_activity enable row level security;

-- Phòng yêu thích (client tự quản qua anon key + RLS).
create table if not exists favorite_rooms (
  user_id uuid references auth.users on delete cascade,
  room_email text not null,
  room_name text,
  primary key (user_id, room_email)
);
alter table favorite_rooms enable row level security;
create policy "manage own favorites" on favorite_rooms
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Nhóm sức chứa cho meeting_room_metadata, dùng cho filter Browse rooms/chatbot.
-- Quy ước hiện tại: <=4 Nhỏ, 5-8 Vừa, 9+ Lớn.
alter table meeting_room_metadata
  add column if not exists capacity_size text generated always as (
    case
      when capacity is null then null::text
      when capacity <= 4 then 'small'::text
      when capacity between 5 and 8 then 'medium'::text
      when capacity > 8 then 'large'::text
      else null::text
    end
  ) stored;
alter table meeting_room_metadata add column if not exists thumbnail_link text;
alter table meeting_room_metadata add column if not exists map_link text;
alter table meeting_room_metadata add column if not exists direction text;
comment on column meeting_room_metadata.map_link is 'Link bản đồ / vị trí phòng họp.';
comment on column meeting_room_metadata.direction is 'Hướng dẫn đi đến phòng họp dạng text.';
alter table meeting_room_metadata add column if not exists direction_vi text;
comment on column meeting_room_metadata.direction_vi is 'Hướng dẫn đi đến phòng họp (tiếng Việt).';
alter table meeting_room_metadata add column if not exists has_tv boolean not null default true;
comment on column meeting_room_metadata.has_tv is 'Phòng có TV hay không (mặc định có).';

-- Cache availability phòng họp. Một background job (app-only Graph) refresh mỗi
-- 15 phút; frontend đọc grid từ đây thay vì gọi Graph trực tiếp.
-- slots: mảng 96 slot 15 phút/ngày, index = hour*4 + minute/15 (0=00:00 .. 95=23:45).
-- Giá trị: 0 = free, 1 = busy.
-- slot_owner_ids: mảng 96 user_profiles.id nullable, dùng để map busy slot nào là của user hiện tại.
-- slot_attendee_ids: mảng jsonb 96 phần tử song song slots/slot_owner_ids. Mỗi
-- phần tử là list user_profiles.id của những người được MỜI vào event ở slot đó
-- (null nếu không có / slot free). Một event có 1 owner (organizer) nhưng nhiều
-- attendee, nên cần list thay vì 1 uuid/slot như slot_owner_ids.
create table if not exists room_availability (
  room_id        uuid not null references meeting_room_metadata(id) on delete cascade,
  date           date not null,
  slots          smallint[] not null,
  slot_owner_ids uuid[] not null default array_fill(null::uuid, ARRAY[96]),
  slot_attendee_ids jsonb not null default to_jsonb(array_fill(null::text, ARRAY[96])),
  -- meetings: list các event (từ calendarView của user) trong phòng/ngày, mỗi phần tử
  -- {id, start "HH:MM", end "HH:MM", owner (email), attendees (emails), subject, body}.
  -- Giữ start/end rõ ràng nên 2 booking liền nhau (1-2, 2-3) KHÔNG bị gộp; cũng là
  -- nguồn cho subject/attendee/body ở modal read-only và chấm ngày có meeting.
  meetings      jsonb not null default '[]'::jsonb,
  updated_at     timestamptz not null default now(),
  primary key (room_id, date),
  constraint room_availability_slots_len check (array_length(slots, 1) = 96),
  constraint room_availability_slot_owner_ids_len check (array_length(slot_owner_ids, 1) = 96),
  constraint room_availability_slot_attendee_ids_len check (jsonb_array_length(slot_attendee_ids) = 96)
);
alter table room_availability
  add column if not exists slot_owner_ids uuid[] not null default array_fill(null::uuid, ARRAY[96]);
alter table room_availability
  add column if not exists slot_attendee_ids jsonb not null default to_jsonb(array_fill(null::text, ARRAY[96]));
alter table room_availability
  add column if not exists meetings jsonb not null default '[]'::jsonb;
-- When Graph free/busy last wrote this row. Distinct from `updated_at`, which ANY
-- writer stamps (_mark/_release_room_availability_owner, sync_my_calendar) — so a
-- scout's own booking used to refresh the very timestamp its staleness guard reads.
-- Only refresh_availability_delegated may set this. NULL = never synced from Graph.
alter table room_availability
  add column if not exists graph_synced_at timestamptz;
alter table room_availability
  drop constraint if exists room_availability_slot_owner_ids_len;
alter table room_availability
  add constraint room_availability_slot_owner_ids_len check (array_length(slot_owner_ids, 1) = 96);
alter table room_availability
  drop constraint if exists room_availability_slot_attendee_ids_len;
alter table room_availability
  add constraint room_availability_slot_attendee_ids_len check (jsonb_array_length(slot_attendee_ids) = 96);
create index if not exists idx_room_availability_date on room_availability(date);
alter table room_availability enable row level security;
-- Không có policy: chỉ service_role (backend) đọc/ghi. Cột `meetings` chứa subject,
-- body và email người họp của mọi phòng — backend chỉ trả phần của chính user.

-- Room Scout: user asks the app to watch availability on a selected date and
-- email them when a room is free for the desired duration/capacity.
create table if not exists room_scouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.user_profiles(id) on delete cascade,
  auth_user_id uuid references auth.users on delete cascade,
  email text not null,
  scout_date date not null default current_date,
  duration_minutes integer not null,
  min_capacity integer default 1,
  capacity_size text,
  capacity_sizes text[] not null default '{}',
  scout_start_time text,
  scout_end_time text,
  office text,
  status text not null default 'active',
  graph_access_token text,
  last_checked_at timestamptz,
  last_notified_at timestamptz,
  last_notified_signature text,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint room_scouts_duration_check check (duration_minutes between 15 and 480),
  constraint room_scouts_capacity_check check (min_capacity is null or min_capacity between 1 and 200),
  constraint room_scouts_capacity_size_check check (capacity_size is null or capacity_size in ('small', 'medium', 'large')),
  constraint room_scouts_status_check check (status in ('active', 'stopped', 'expired', 'failed', 'canceled', 'success'))
);
alter table room_scouts add column if not exists auth_user_id uuid references auth.users on delete cascade;
alter table room_scouts add column if not exists scout_date date;
update room_scouts
set scout_date = (created_at at time zone 'Asia/Ho_Chi_Minh')::date
where scout_date is null;
alter table room_scouts
  alter column scout_date set default ((now() at time zone 'Asia/Ho_Chi_Minh')::date);
alter table room_scouts alter column scout_date set not null;
alter table room_scouts add column if not exists graph_access_token text;
comment on column room_scouts.graph_access_token is
  'Same rule as user_activity.graph_access_token: encrypted token only for '
  'paste-token scouts (auth_user_id is null), NULL for Microsoft OAuth scouts.';
alter table room_scouts add column if not exists office text;
alter table room_scouts add column if not exists last_notified_signature text;
alter table room_scouts add column if not exists capacity_size text;
alter table room_scouts add column if not exists capacity_sizes text[] not null default '{}';
update room_scouts
set capacity_sizes = array[capacity_size]
where capacity_size is not null and cardinality(capacity_sizes) = 0;
alter table room_scouts
  drop constraint if exists room_scouts_capacity_sizes_check;
alter table room_scouts
  add constraint room_scouts_capacity_sizes_check check (
    capacity_sizes <@ array['small', 'medium', 'large']::text[]
  );
create or replace function sync_room_scout_capacity_sizes()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.capacity_size is not null
     and (new.capacity_sizes is null or cardinality(new.capacity_sizes) = 0) then
    new.capacity_sizes := array[new.capacity_size];
  end if;
  return new;
end;
$$;
drop trigger if exists trg_sync_room_scout_capacity_sizes on room_scouts;
create trigger trg_sync_room_scout_capacity_sizes
before insert or update of capacity_size, capacity_sizes on room_scouts
for each row execute function sync_room_scout_capacity_sizes();
alter table room_scouts add column if not exists scout_start_time text;
alter table room_scouts add column if not exists scout_end_time text;
-- When true, scouting treats the 12:00-13:00 lunch window as free/skippable.
alter table room_scouts add column if not exists ignore_lunch_break boolean not null default false;
-- When true, the scout only considers rooms with a TV (meeting_room_metadata.has_tv).
alter table room_scouts add column if not exists require_tv boolean not null default false;
-- Scout now auto-books: this tracks the in-flight (pending) booking so the next
-- processing cycle can re-check whether the room accepted or declined.
alter table room_scouts add column if not exists pending_activity_id uuid
  references public.user_activity(id) on delete set null;
-- The room + exact window an auto-book landed, so the tab can show a success
-- screen; acknowledged_at records when the user dismissed it ("Great").
alter table room_scouts add column if not exists booked_room_email text;
alter table room_scouts add column if not exists booked_start_time text;
alter table room_scouts add column if not exists booked_end_time text;
alter table room_scouts add column if not exists acknowledged_at timestamptz;
-- Room+window pairs whose meeting request the room DECLINED. Auto-booking treats
-- them as busy on later cycles; without this the scout re-books the same block
-- every minute forever (decline -> sync deletes the event -> slots read free
-- again). See migrate_room_scout_declined_attempts.sql.
alter table room_scouts add column if not exists declined_attempts jsonb not null default '[]'::jsonb;
create index if not exists idx_room_scouts_user_status on room_scouts(user_id, status);
create index if not exists idx_room_scouts_active_expires on room_scouts(status, expires_at);
alter table room_scouts enable row level security;
create policy "users can read own room scouts" on room_scouts
  for select to authenticated using ((select auth.uid()) = auth_user_id);
-- Không có policy update: scheduler tin các cột của scout (user_id,
-- pending_activity_id, ...), nên chỉ backend được ghi.

-- Client không gọi PostgREST trực tiếp: thu quyền ghi ở mức bảng làm lớp chặn thứ hai.
revoke insert, update, delete on room_availability, room_scouts, thread, messages
  from anon, authenticated;

-- Nhật ký xử lý webhook "user.revoke.consent" (Zalo Mini App) — bằng chứng đã xoá
-- dữ liệu khi user rút lại sự đồng ý. Xem migrate_zalo_user_data_revoke.sql.
-- Server-side only (service-role). RLS bật, không policy => chặn mọi client.
create table if not exists zalo_data_revocations (
  id uuid primary key default gen_random_uuid(),
  event text not null,
  app_id text,
  zalo_user_id text not null,
  event_timestamp bigint,
  matched_profiles integer not null default 0,
  purged boolean not null default false,
  detail jsonb,
  received_at timestamptz not null default now()
);
create index if not exists idx_zalo_data_revocations_user
  on zalo_data_revocations (zalo_user_id, received_at desc);
alter table zalo_data_revocations enable row level security;

-- Supabase-native midnight seed job for room_availability.
-- Runs at 17:00 UTC, which is 00:00 Asia/Ho_Chi_Minh (GMT+7). The function
-- creates missing rows only, so existing availability data is never overwritten.
create extension if not exists pg_cron with schema extensions;

create schema if not exists app_private;

create or replace function app_private.seed_room_availability(
  seed_start_date date default ((now() at time zone 'Asia/Ho_Chi_Minh')::date),
  seed_days integer default 18
)
returns table(
  start_date date,
  end_date date,
  in_use_rooms bigint,
  target_rows bigint,
  inserted_rows bigint,
  missing_rows bigint
)
language plpgsql
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_start_date date := seed_start_date;
  v_days integer := greatest(seed_days, 0);
  v_target_date date := seed_start_date + greatest(seed_days, 1) - 1;
begin
  if v_days = 0 then
    return query
    select v_start_date, v_start_date - 1, 0::bigint, 0::bigint, 0::bigint, 0::bigint;
    return;
  end if;

  return query
  with target_rows as (
    select
      m.id as room_id,
      v_target_date as date
    from public.meeting_room_metadata m
    where m.in_use is true
  ), inserted as (
    insert into public.room_availability (
      room_id,
      date,
      slots,
      slot_owner_ids,
      updated_at
    )
    select
      room_id,
      date,
      array_fill((-1)::smallint, array[96]),
      array_fill(null::uuid, array[96]),
      now()
    from target_rows
    on conflict (room_id, date) do nothing
    returning room_id, date
  )
  select
    v_start_date,
    v_target_date,
    (select count(*) from public.meeting_room_metadata where in_use is true),
    (select count(*) from target_rows),
    (select count(*) from inserted),
    (select count(*) from target_rows t where not exists (
      select 1
      from public.room_availability ra
      where ra.room_id = t.room_id
        and ra.date = t.date
    ));
end;
$function$;

revoke all on function app_private.seed_room_availability(date, integer)
  from public, anon, authenticated;

select cron.unschedule(jobid)
from cron.job
where jobname = 'seed_room_availability_midnight_gmt7';

select cron.schedule(
  'seed_room_availability_midnight_gmt7',
  '5 17 * * *',
  $$select * from app_private.seed_room_availability();$$
);

-- Bảng vàng cho minigame đoán tên phòng (/minigame). Mỗi lượt chơi xong là 1 dòng;
-- bảng vàng lấy điểm cao nhất của mỗi người. Chỉ backend (service role) đọc/ghi,
-- nên bật RLS mà không có policy nào.
create table if not exists minigame_scores (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid references auth.users on delete set null,
  email text not null,
  score integer not null,
  correct integer not null default 0,
  close integer not null default 0,
  attempted integer not null default 0,
  created_at timestamptz not null default now()
);
alter table minigame_scores enable row level security;
-- Mỗi minigame có bảng vàng riêng: guess (ảnh -> tên), recall (nhớ tên phòng),
-- quiz (chọn tầng/toà/chỉ đường).
alter table minigame_scores add column if not exists game text not null default 'guess';
drop index if exists idx_minigame_scores_score;
create index if not exists idx_minigame_scores_game_score
  on minigame_scores (game, score desc, created_at);
-- Mỗi lượt chơi là 1 dòng trên bảng vàng (1 người có thể có nhiều lượt), hiển thị
-- theo domain. Admin có thể chơi hộ người khác (vd quầy sự kiện) nên domain không
-- nhất thiết trùng email người đăng nhập. attempt_id = gameId để đánh dấu lượt
-- vừa chơi trên bảng vàng.
alter table minigame_scores add column if not exists domain text;
update minigame_scores set domain = split_part(email, '@', 1) where domain is null;
alter table minigame_scores add column if not exists attempt_id text;

-- Đánh giá 1-5 của người dùng, dùng chung cho mọi chỗ có chấm điểm. Mỗi lần gửi là
-- 1 dòng (không ghi đè), điểm hiện tại là lần gửi mới nhất.
--   source  : chấm ở đâu, vd 'recap'. Danh sách hợp lệ nằm ở backend/app/ratings.py,
--             nên thêm chỗ chấm mới không cần migration.
--   ref     : chấm cho cái gì trong source đó, vd '2026' (recap năm nào); '' nếu không có.
--   attempt : lần gửi thứ mấy của người này cho source + ref đó. Backend giới hạn số
--             lần; khoá unique chặn 2 request song song cùng chiếm một lượt.
-- Chỉ backend (service role) đọc/ghi, nên bật RLS mà không có policy nào.
create table if not exists ratings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references user_profiles on delete cascade,
  source text not null,
  ref text not null default '',
  attempt smallint not null check (attempt >= 1),
  score smallint not null check (score between 1 and 5),
  created_at timestamptz not null default now(),
  unique (user_id, source, ref, attempt)
);
create index if not exists idx_ratings_source_ref
  on ratings (source, ref, created_at desc);
alter table ratings enable row level security;
revoke all on ratings from anon, authenticated;
