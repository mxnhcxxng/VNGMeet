-- Per-user lunch break end ("giờ nghỉ trưa" in Settings). The lunch break runs
-- 12:00 -> lunch_break_end; Room Scout's "Bỏ qua giờ nghỉ trưa" blocks that window.
-- Allowed values: '13:00' (12:00-13:00) or '13:30' (12:00-13:30).
alter table user_profiles add column if not exists lunch_break_end text not null default '13:30';
alter table user_profiles alter column lunch_break_end set default '13:30';
update user_profiles set lunch_break_end = '13:30' where lunch_break_end is null;
alter table user_profiles drop constraint if exists user_profiles_lunch_break_end_check;
alter table user_profiles
  add constraint user_profiles_lunch_break_end_check
  check (lunch_break_end in ('13:00', '13:30')) not valid;
