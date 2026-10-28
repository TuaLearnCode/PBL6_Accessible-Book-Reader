-- PBL6 / SRS v1.0.1. Existing Supabase projects are baselined at version 1.
create extension if not exists pgcrypto;

create type public.app_role as enum ('user', 'admin');
create type public.account_status as enum ('active', 'locked');
create type public.document_source as enum ('camera', 'pdf');
create type public.document_status as enum ('uploaded', 'processing', 'completed', 'failed', 'partial');
create type public.page_status as enum ('pending', 'processing', 'completed', 'failed');
create type public.element_type as enum ('title', 'paragraph', 'formula', 'table', 'figure', 'geometry');
create type public.reading_status as enum ('reading', 'paused', 'completed');
create type public.job_status as enum ('queued', 'running', 'completed', 'failed');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  email text,
  role public.app_role not null default 'user',
  status public.account_status not null default 'active',
  reading_speed numeric(4,2) not null default 1.00 check (reading_speed between 0.50 and 3.00),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.profiles is 'User profile; credentials and OAuth identities live in auth.users.';

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  source_type public.document_source not null,
  original_file_name text,
  file_url text,
  cloudinary_public_id text,
  mime_type text,
  page_count integer check (page_count is null or page_count >= 1),
  pdf_kind text check (pdf_kind in ('text_layer', 'scan', 'mixed') or pdf_kind is null),
  status public.document_status not null default 'uploaded',
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.document_pages (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  page_number integer not null check (page_number >= 1),
  image_url text,
  extracted_text text,
  structured_content jsonb not null default '{}'::jsonb,
  status public.page_status not null default 'pending',
  error_message text,
  processing_ms integer check (processing_ms is null or processing_ms >= 0),
  created_at timestamptz not null default now(),
  unique (document_id, page_number),
  unique (id, document_id)
);

create table public.document_elements (
  id uuid primary key default gen_random_uuid(),
  page_id uuid not null references public.document_pages(id) on delete cascade,
  type public.element_type not null,
  reading_order integer not null check (reading_order >= 0),
  text_content text,
  spoken_text text,
  bounding_box jsonb,
  confidence numeric(5,4) check (confidence is null or confidence between 0 and 1),
  extra_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (page_id, reading_order)
);

create table public.formulas (
  element_id uuid primary key references public.document_elements(id) on delete cascade,
  latex text,
  spoken_text text,
  cropped_image_url text
);
create table public.figures (
  element_id uuid primary key references public.document_elements(id) on delete cascade,
  image_url text,
  description text,
  figure_kind text check (figure_kind in ('image','chart','geometry') or figure_kind is null)
);
create table public.document_tables (
  element_id uuid primary key references public.document_elements(id) on delete cascade,
  row_count integer check (row_count is null or row_count >= 0),
  column_count integer check (column_count is null or column_count >= 0),
  cells jsonb not null default '[]'::jsonb,
  description text
);

create table public.reading_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  document_id uuid not null references public.documents(id) on delete cascade,
  status public.reading_status not null default 'paused',
  started_at timestamptz not null default now(),
  last_accessed_at timestamptz not null default now(),
  ended_at timestamptz
);
create table public.reading_positions (
  session_id uuid primary key references public.reading_sessions(id) on delete cascade,
  page_id uuid references public.document_pages(id) on delete set null,
  element_id uuid references public.document_elements(id) on delete set null,
  sentence_index integer not null default 0 check (sentence_index >= 0),
  speed numeric(4,2) not null default 1.00 check (speed between 0.50 and 3.00),
  updated_at timestamptz not null default now()
);
create table public.voice_command_logs (
  id bigint generated always as identity primary key,
  session_id uuid not null references public.reading_sessions(id) on delete cascade,
  command text not null,
  recognized_text text,
  is_success boolean not null,
  created_at timestamptz not null default now()
);
create table public.processing_jobs (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  page_id uuid references public.document_pages(id) on delete cascade,
  job_type text not null check (job_type in ('pdf_parse','ocr','layout','formula','table','figure','geometry')),
  status public.job_status not null default 'queued',
  attempt_count integer not null default 0 check (attempt_count >= 0),
  duration_ms integer check (duration_ms is null or duration_ms >= 0),
  error_message text,
  request_id text,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
create table public.system_logs (
  id bigint generated always as identity primary key,
  actor_user_id uuid references public.profiles(id) on delete set null,
  level text not null check (level in ('info','warning','error')),
  event_type text not null,
  message text,
  context jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index idx_documents_owner_created on public.documents(owner_id, created_at desc);
create index idx_documents_status on public.documents(status);
create index idx_pages_document on public.document_pages(document_id, page_number);
create index idx_elements_page_order on public.document_elements(page_id, reading_order);
create index idx_sessions_user_recent on public.reading_sessions(user_id, last_accessed_at desc);
create index idx_sessions_document on public.reading_sessions(document_id);
create index idx_commands_session_time on public.voice_command_logs(session_id, created_at desc);
create index idx_jobs_status_created on public.processing_jobs(status, created_at);
create index idx_jobs_document on public.processing_jobs(document_id);
create index idx_system_logs_created on public.system_logs(created_at desc);

create function public.is_active_user() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.status = 'active')
$$;
create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'admin' and p.status = 'active')
$$;
create function public.can_read_document(p_document_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_active_user() and (public.is_admin() or exists (
    select 1 from public.documents d where d.id = p_document_id and d.owner_id = (select auth.uid())
  ))
$$;
create function public.can_read_session(p_session_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_active_user() and (public.is_admin() or exists (
    select 1 from public.reading_sessions s join public.documents d on d.id = s.document_id
    where s.id = p_session_id and s.user_id = (select auth.uid()) and d.owner_id = s.user_id
  ))
$$;

create function public.validate_reading_session() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from public.documents d where d.id = new.document_id and d.owner_id = new.user_id) then
    raise exception 'Reading session user must own document';
  end if;
  return new;
end $$;
create trigger trg_validate_session before insert or update of user_id, document_id
on public.reading_sessions for each row execute function public.validate_reading_session();

create function public.validate_reading_position() returns trigger
language plpgsql set search_path = '' as $$
declare v_doc uuid; v_page uuid;
begin
  select document_id into v_doc from public.reading_sessions where id = new.session_id;
  if v_doc is null then raise exception 'Unknown reading session'; end if;
  if new.page_id is not null and not exists
    (select 1 from public.document_pages where id = new.page_id and document_id = v_doc) then
    raise exception 'Page does not belong to session document';
  end if;
  if new.element_id is not null then
    select page_id into v_page from public.document_elements where id = new.element_id;
    if v_page is null or (new.page_id is not null and v_page <> new.page_id)
      or not exists (select 1 from public.document_pages where id = v_page and document_id = v_doc) then
      raise exception 'Element does not belong to session document/page';
    end if;
    if new.page_id is null then new.page_id := v_page; end if;
  end if;
  return new;
end $$;
create trigger trg_validate_position before insert or update
on public.reading_positions for each row execute function public.validate_reading_position();

create function public.validate_job_page() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.page_id is not null and not exists
    (select 1 from public.document_pages where id = new.page_id and document_id = new.document_id) then
    raise exception 'Processing job page must belong to its document';
  end if;
  return new;
end $$;
create trigger trg_validate_job_page before insert or update of document_id, page_id
on public.processing_jobs for each row execute function public.validate_job_page();

create function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;
create trigger trg_profile_updated before update on public.profiles
for each row execute function public.set_updated_at();
create trigger trg_document_updated before update on public.documents
for each row execute function public.set_updated_at();
create trigger trg_position_updated before update on public.reading_positions
for each row execute function public.set_updated_at();

create function public.handle_new_auth_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'))
  on conflict (id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_auth_user();

alter table public.profiles enable row level security;
alter table public.documents enable row level security;
alter table public.document_pages enable row level security;
alter table public.document_elements enable row level security;
alter table public.formulas enable row level security;
alter table public.figures enable row level security;
alter table public.document_tables enable row level security;
alter table public.reading_sessions enable row level security;
alter table public.reading_positions enable row level security;
alter table public.voice_command_logs enable row level security;
alter table public.processing_jobs enable row level security;
alter table public.system_logs enable row level security;

create policy profiles_read on public.profiles for select to authenticated
using (public.is_active_user() and (id = (select auth.uid()) or public.is_admin()));
create policy documents_read on public.documents for select to authenticated using (public.can_read_document(id));
create policy pages_read on public.document_pages for select to authenticated using (public.can_read_document(document_id));
create policy elements_read on public.document_elements for select to authenticated
using (exists (select 1 from public.document_pages p where p.id = page_id and public.can_read_document(p.document_id)));
create policy formulas_read on public.formulas for select to authenticated
using (exists (select 1 from public.document_elements e join public.document_pages p on p.id=e.page_id where e.id=element_id and public.can_read_document(p.document_id)));
create policy figures_read on public.figures for select to authenticated
using (exists (select 1 from public.document_elements e join public.document_pages p on p.id=e.page_id where e.id=element_id and public.can_read_document(p.document_id)));
create policy tables_read on public.document_tables for select to authenticated
using (exists (select 1 from public.document_elements e join public.document_pages p on p.id=e.page_id where e.id=element_id and public.can_read_document(p.document_id)));
create policy sessions_read on public.reading_sessions for select to authenticated using (public.can_read_session(id));
create policy positions_read on public.reading_positions for select to authenticated using (public.can_read_session(session_id));
create policy commands_read on public.voice_command_logs for select to authenticated using (public.can_read_session(session_id));
create policy jobs_read on public.processing_jobs for select to authenticated using (public.can_read_document(document_id));
create policy logs_admin_read on public.system_logs for select to authenticated using (public.is_admin());

revoke all on all tables in schema public from anon, authenticated;
grant usage on schema public to authenticated;
grant select on public.profiles, public.documents, public.document_pages,
  public.document_elements, public.formulas, public.figures, public.document_tables,
  public.reading_sessions, public.reading_positions, public.voice_command_logs,
  public.processing_jobs, public.system_logs to authenticated;
revoke all on function public.is_active_user(), public.is_admin(),
  public.can_read_document(uuid), public.can_read_session(uuid) from public;
grant execute on function public.is_active_user(), public.is_admin(),
  public.can_read_document(uuid), public.can_read_session(uuid) to authenticated;
