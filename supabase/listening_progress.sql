-- Lịch sử nghe sách nói. Chạy một lần trong Supabase Dashboard > SQL Editor.
create table if not exists public.listening_progress (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  book_id uuid not null references public.books (id) on delete cascade,
  chapter_id uuid not null references public.chapters (id) on delete cascade,
  position_seconds integer not null default 0 check (position_seconds >= 0),
  completed boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, chapter_id)
);

alter table public.listening_progress enable row level security;

grant select, insert, update, delete on public.listening_progress to authenticated;

drop policy if exists "Own listening progress" on public.listening_progress;
create policy "Own listening progress" on public.listening_progress
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
