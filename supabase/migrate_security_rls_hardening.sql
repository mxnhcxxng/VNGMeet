-- Gỡ các policy RLS mở cho client mà app không dùng tới.
--
-- Frontend và Mini App KHÔNG gọi PostgREST trực tiếp: mọi đọc/ghi đều đi qua
-- backend bằng service_role (bỏ qua RLS). Anon key thì công khai trong bundle
-- frontend, nên mỗi policy cho `authenticated` là một cửa ai có Supabase JWT cũng
-- gọi thẳng được, bỏ qua mọi kiểm tra của backend.
--
-- Chạy được bất cứ lúc nào (không phụ thuộc bản deploy backend). Idempotent.

-- 1) room_availability: policy cũ cho MỌI user đã đăng nhập đọc cả cột `meetings`
--    (subject, bodyPreview, email người tổ chức + người được mời) của mọi phòng.
--    Backend chỉ trả cuộc họp của chính user (room_resources._my_meetings_for_room).
drop policy if exists "authenticated_can_read_availability" on room_availability;

-- 2) room_scouts: policy update cho user sửa MỌI cột của scout mình (user_id,
--    pending_activity_id, email, graph_access_token...), mà scheduler lại tin các
--    cột đó. Dừng scout đã có endpoint backend.
drop policy if exists "users can stop own room scouts" on room_scouts;

-- 3) thread / messages: chỉ backend ghi. Giữ các policy SELECT "own" (chỉ đọc
--    dữ liệu của chính mình), bỏ các policy ghi.
drop policy if exists "users can create own threads" on thread;
drop policy if exists "users can update own threads" on thread;
drop policy if exists "users can delete own threads" on thread;
drop policy if exists "users can create messages in own threads" on messages;

-- 4) Lớp chặn thứ hai: thu quyền ghi ở mức bảng, để lỡ sau này có ai thêm policy
--    hoặc tắt RLS thì client vẫn không ghi được. service_role có grant riêng nên
--    backend không bị ảnh hưởng.
revoke insert, update, delete on room_availability, room_scouts, thread, messages
  from anon, authenticated;
