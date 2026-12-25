-- Piket Zero: skema database (jalankan di Supabase > SQL Editor, urut 0001 lalu 0002)

create extension if not exists pgcrypto;

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null check (slug ~ '^[a-z0-9-]{2,32}$'),
  name text not null,
  logo_url text,
  accent_color text not null default '#0D9488',
  timezone text not null default 'Asia/Jakarta',
  active_weekdays int[] not null default '{1,2,3,4,5}',
  pic_level text default 'XI',            -- level kelas penanggung jawab piket
  created_at timestamptz not null default now()
);

create type public.user_role as enum ('super_admin', 'admin', 'sekretaris', 'petugas');

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  org_id uuid references public.organizations on delete cascade,
  username text not null,
  full_name text,
  role public.user_role not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (org_id, username)
);

-- kelas / kelompok
create table public.groups (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations on delete cascade,
  name text not null,
  level text,                              -- mis. X / XI / XII
  sort int not null default 0,
  unique (org_id, name)
);

-- siswa / anggota
create table public.members (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations on delete cascade,
  group_id uuid references public.groups on delete set null,
  name text not null,
  name_normalized text not null,
  nis text,
  gender char(1) check (gender in ('L', 'P')),
  cohort text,                             -- angkatan, mis. 'Resimen 5'
  can_be_officer boolean not null default false,
  duty_count int not null default 0,       -- jumlah piket pada putaran berjalan
  created_at timestamptz not null default now()
);
create index members_org_name on public.members (org_id, name_normalized);

-- jenis piket (mis. Piket Gerbang, Pelanggaran Kegiatan)
create table public.duty_types (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations on delete cascade,
  name text not null,
  description text,
  open_time time,                          -- null = buka 24 jam
  close_time time,
  multi_select boolean not null default false,
  officers_per_day int not null default 4,
  sort int not null default 0
);

create table public.violation_types (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations on delete cascade,
  duty_type_id uuid not null references public.duty_types on delete cascade,
  code text,
  label text not null,
  points int not null default 0,
  sort int not null default 0
);

create table public.violations (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations on delete cascade,
  duty_type_id uuid not null references public.duty_types on delete cascade,
  member_id uuid references public.members on delete set null,
  member_name text not null,
  group_name text,
  violation_type_ids uuid[] not null check (cardinality(violation_type_ids) > 0),
  note text,
  recorded_by uuid references public.profiles on delete set null,
  recorded_at timestamptz not null default now(),
  client_id uuid unique                    -- mencegah data dobel dari antrean offline
);
create index violations_org_time on public.violations (org_id, recorded_at desc);

create table public.schedules (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations on delete cascade,
  weekday int not null check (weekday between 1 and 7),
  duty_type_id uuid not null references public.duty_types on delete cascade,
  pic_member_id uuid references public.members on delete set null,
  officer_member_ids uuid[] not null default '{}',
  updated_at timestamptz not null default now(),
  unique (org_id, weekday, duty_type_id)
);

create table public.officer_attendance (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations on delete cascade,
  member_id uuid not null references public.members on delete cascade,
  date date not null,
  status text not null check (status in ('hadir', 'izin', 'sakit', 'alpa')),
  unique (org_id, member_id, date)
);

-- realtime untuk dashboard
alter publication supabase_realtime add table public.violations, public.schedules, public.officer_attendance;
