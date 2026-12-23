-- Đánh giá 1-5 của người dùng, dùng chung cho mọi chỗ có chấm điểm. Mỗi lần gửi là
-- 1 dòng (không ghi đè), điểm hiện tại là lần gửi mới nhất.
--   source  : chấm ở đâu, vd 'recap'. Danh sách hợp lệ nằm ở backend/app/ratings.py,
--             nên thêm chỗ chấm mới không cần migration.
--   ref     : chấm cho cái gì trong source đó, vd '2026' (recap năm nào); '' nếu không có.
--   attempt : lần gửi thứ mấy của người này cho source + ref đó. Backend giới hạn số
--             lần; khoá unique chặn 2 request song song cùng chiếm một lượt.
-- Chỉ backend (service role) đọc/ghi, nên bật RLS mà không có policy nào.
-- Idempotent. Chạy trước khi deploy backend (thiếu bảng thì phần đánh giá tự ẩn).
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
