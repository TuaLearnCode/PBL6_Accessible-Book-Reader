-- Lịch sử đọc: tổng thời gian đọc (giây) của mỗi phiên, do Android gửi dạng số giây tăng thêm.
alter table public.reading_sessions
  add column if not exists reading_seconds integer not null default 0 check (reading_seconds >= 0);
