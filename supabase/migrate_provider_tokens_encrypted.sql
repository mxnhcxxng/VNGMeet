-- provider_tokens.refresh_token: bắt buộc lưu dạng mã hoá ("fernet:...").
--
-- Từ bản backend này, auth.store_refresh_token mã hoá trước khi ghi (cùng khoá
-- SCHEDULED_TOKEN_ENCRYPTION_KEY với graph_token_pool / user_activity), và lúc
-- khởi động backend tự mã hoá các dòng plaintext cũ
-- (auth.encrypt_legacy_refresh_tokens, log "encrypted N legacy plaintext ...").
--
-- CHẠY SAU KHI đã deploy backend mới và nó đã khởi động xong. Kiểm tra trước:
--
--   select count(*) from provider_tokens where refresh_token not like 'fernet:%';
--
-- Phải ra 0. Nếu còn dòng plaintext, lệnh dưới sẽ báo lỗi và không đổi gì, nên
-- chạy sớm cũng không hỏng dữ liệu.
alter table provider_tokens
  drop constraint if exists provider_tokens_refresh_token_encrypted;
alter table provider_tokens
  add constraint provider_tokens_refresh_token_encrypted
  check (refresh_token like 'fernet:%');

comment on column provider_tokens.refresh_token is
  'Microsoft refresh token, Fernet-encrypted ("fernet:<ciphertext>", key '
  'SCHEDULED_TOKEN_ENCRYPTION_KEY). Never stored in plaintext.';
