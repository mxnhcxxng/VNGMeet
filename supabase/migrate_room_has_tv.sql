-- Phòng họp có TV hay không. Mặc định là có; chỉ các phòng KHÔNG có TV mới hiện
-- nhãn "Không có TV" ở các màn đặt phòng (web, Mini App, chatbot, email Săn phòng).
--
-- CHẠY FILE NÀY TRƯỚC KHI DEPLOY BACKEND: backend select thẳng has_tv và require_tv,
-- thiếu cột thì API danh sách phòng / lưới đặt phòng / Săn phòng sẽ lỗi.
alter table meeting_room_metadata add column if not exists has_tv boolean not null default true;
comment on column meeting_room_metadata.has_tv is 'Phòng có TV hay không (mặc định có).';

update meeting_room_metadata
  set has_tv = false
  where lower(email) in ('campus.nottingham@vng.com.vn', 'campus.lyon@vng.com.vn');

-- Săn phòng: chỉ tìm phòng có TV. Phiên đang chạy giữ false (không đổi hành vi).
alter table room_scouts add column if not exists require_tv boolean not null default false;

-- Kiểm tra: phải ra đúng 2 dòng Lyon và Nottingham.
select name, email, office, has_tv from meeting_room_metadata where not has_tv order by name;
