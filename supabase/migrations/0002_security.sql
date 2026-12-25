-- Piket Zero: fungsi bantu, trigger, dan Row Level Security

create or replace function public.my_org() returns uuid
language sql stable security definer set search_path = public as $$
  select org_id from profiles where id = auth.uid() and active
$$;

create or replace function public.my_role() returns public.user_role
language sql stable security definer set search_path = public as $$
  select role from profiles where id = auth.uid() and active
$$;

create or replace function public.has_role(roles public.user_role[]) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.my_role() = any(roles), false)
$$;

-- Validasi input pelanggaran: jam buka per jenis piket diperiksa di server.
create or replace function public.enforce_violation_rules() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  dt duty_types;
  tz text;
  t time;
begin
  select * into dt from duty_types where id = new.duty_type_id and org_id = new.org_id;
  if not found then
    raise exception 'Jenis piket tidak valid';
  end if;

  new.recorded_by := auth.uid();
  -- antrean offline boleh membawa waktu catat asli, maksimal 3 hari ke belakang
  if new.recorded_at > now() + interval '5 minutes' or new.recorded_at < now() - interval '3 days' then
    new.recorded_at := now();
  end if;

  if dt.open_time is not null and dt.close_time is not null and public.my_role() <> 'admin' then
    select timezone into tz from organizations where id = new.org_id;
    t := (new.recorded_at at time zone tz)::time;
    if t < dt.open_time or t > dt.close_time then
      raise exception 'Input % hanya dibuka pukul % - %', dt.name,
        to_char(dt.open_time, 'HH24:MI'), to_char(dt.close_time, 'HH24:MI');
    end if;
  end if;
  return new;
end $$;

create trigger violations_rules before insert on public.violations
for each row execute function public.enforce_violation_rules();

-- Putaran jadwal adil: tambah hitungan piket & reset putaran (sekretaris/admin)
create or replace function public.bump_duty_counts(member_ids uuid[]) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.has_role('{sekretaris,admin}') then raise exception 'Tidak diizinkan'; end if;
  update members set duty_count = duty_count + 1
  where org_id = public.my_org() and id = any(member_ids);
end $$;

create or replace function public.reset_duty_round() returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.has_role('{sekretaris,admin}') then raise exception 'Tidak diizinkan'; end if;
  update members set duty_count = 0 where org_id = public.my_org();
end $$;

-- ===== Row Level Security =====
alter table public.organizations enable row level security;
alter table public.profiles enable row level security;
alter table public.groups enable row level security;
alter table public.members enable row level security;
alter table public.duty_types enable row level security;
alter table public.violation_types enable row level security;
alter table public.violations enable row level security;
alter table public.schedules enable row level security;
alter table public.officer_attendance enable row level security;

-- organisasi: anggota membaca organisasinya; admin mengubah; super admin mengelola semua
create policy org_select on public.organizations for select
  using (id = public.my_org() or public.has_role('{super_admin}'));
create policy org_update on public.organizations for update
  using ((id = public.my_org() and public.has_role('{admin}')) or public.has_role('{super_admin}'));
create policy org_insert on public.organizations for insert with check (public.has_role('{super_admin}'));
create policy org_delete on public.organizations for delete using (public.has_role('{super_admin}'));

-- profil: dibaca sesama organisasi; dibuat/diubah lewat server (service role)
create policy profiles_select on public.profiles for select
  using (id = auth.uid() or org_id = public.my_org() or public.has_role('{super_admin}'));

-- data master: semua anggota organisasi membaca, admin mengelola
create policy groups_select on public.groups for select using (org_id = public.my_org());
create policy groups_write on public.groups for all
  using (org_id = public.my_org() and public.has_role('{admin}'))
  with check (org_id = public.my_org() and public.has_role('{admin}'));

create policy members_select on public.members for select using (org_id = public.my_org());
create policy members_write on public.members for all
  using (org_id = public.my_org() and public.has_role('{admin}'))
  with check (org_id = public.my_org() and public.has_role('{admin}'));

create policy duty_types_select on public.duty_types for select using (org_id = public.my_org());
create policy duty_types_write on public.duty_types for all
  using (org_id = public.my_org() and public.has_role('{admin}'))
  with check (org_id = public.my_org() and public.has_role('{admin}'));

create policy violation_types_select on public.violation_types for select using (org_id = public.my_org());
create policy violation_types_write on public.violation_types for all
  using (org_id = public.my_org() and public.has_role('{admin}'))
  with check (org_id = public.my_org() and public.has_role('{admin}'));

-- pelanggaran: petugas & admin input; sekretaris & admin edit/hapus
create policy violations_select on public.violations for select using (org_id = public.my_org());
create policy violations_insert on public.violations for insert
  with check (org_id = public.my_org() and public.has_role('{petugas,admin}'));
create policy violations_update on public.violations for update
  using (org_id = public.my_org() and public.has_role('{sekretaris,admin}'))
  with check (org_id = public.my_org());
create policy violations_delete on public.violations for delete
  using (org_id = public.my_org() and public.has_role('{sekretaris,admin}'));

-- jadwal: sekretaris & admin
create policy schedules_select on public.schedules for select using (org_id = public.my_org());
create policy schedules_write on public.schedules for all
  using (org_id = public.my_org() and public.has_role('{sekretaris,admin}'))
  with check (org_id = public.my_org() and public.has_role('{sekretaris,admin}'));

-- absensi petugas: petugas, sekretaris, admin
create policy attendance_select on public.officer_attendance for select using (org_id = public.my_org());
create policy attendance_write on public.officer_attendance for all
  using (org_id = public.my_org() and public.has_role('{petugas,sekretaris,admin}'))
  with check (org_id = public.my_org() and public.has_role('{petugas,sekretaris,admin}'));
