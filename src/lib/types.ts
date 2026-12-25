export type Role = "super_admin" | "admin" | "sekretaris" | "petugas";

export interface Organization {
  id: string;
  slug: string;
  name: string;
  logo_url: string | null;
  accent_color: string;
  timezone: string;
  active_weekdays: number[];
  pic_level: string | null;
}

export interface Profile {
  id: string;
  org_id: string | null;
  username: string;
  full_name: string | null;
  role: Role;
  active: boolean;
  organization?: Organization | null;
}

export interface Group { id: string; org_id: string; name: string; level: string | null; sort: number }

export interface Member {
  id: string;
  org_id: string;
  group_id: string | null;
  name: string;
  name_normalized: string;
  nis: string | null;
  gender: "L" | "P" | null;
  cohort: string | null;
  can_be_officer: boolean;
  duty_count: number;
}

export interface DutyType {
  id: string;
  org_id: string;
  name: string;
  description: string | null;
  open_time: string | null;
  close_time: string | null;
  multi_select: boolean;
  officers_per_day: number;
  sort: number;
}

export interface ViolationType {
  id: string;
  org_id: string;
  duty_type_id: string;
  code: string | null;
  label: string;
  points: number;
  sort: number;
}

export interface Violation {
  id: string;
  org_id: string;
  duty_type_id: string;
  member_id: string | null;
  member_name: string;
  group_name: string | null;
  violation_type_ids: string[];
  note: string | null;
  recorded_by: string | null;
  recorded_at: string;
  client_id: string | null;
}

export interface Schedule {
  id: string;
  org_id: string;
  weekday: number;
  duty_type_id: string;
  pic_member_id: string | null;
  officer_member_ids: string[];
}

export const ROLE_LABEL: Record<Role, string> = {
  super_admin: "Super Admin",
  admin: "Admin",
  sekretaris: "Sekretaris",
  petugas: "Petugas",
};

export const WEEKDAYS = ["", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"];
