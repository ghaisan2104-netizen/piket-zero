"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { currentProfile, supabaseAdmin, supabaseServer } from "@/lib/supabase/server";
import { USERNAME_RE, toAuthEmail } from "@/lib/username";
import type { Role } from "@/lib/types";

export interface ActionResult {
  ok: boolean;
  error?: string;
}

export async function loginAction(_: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const rawOrg = String(formData.get("orgSlug") ?? "").trim().toLowerCase();
  const username = String(formData.get("username") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");

  if (!USERNAME_RE.test(username) || !password) {
    return { ok: false, error: "Username minimal 3 karakter dan password wajib diisi." };
  }

  const email = toAuthEmail(username, rawOrg || null);
  const supabase = await supabaseServer();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });

  if (error || !data.user) {
    return { ok: false, error: "Kode organisasi, username, atau password salah." };
  }

  const { data: prof } = await supabase
    .from("profiles")
    .select("role, active")
    .eq("id", data.user.id)
    .single();

  if (!prof || !prof.active) {
    await supabase.auth.signOut();
    return { ok: false, error: "Akun tidak aktif. Hubungi Admin." };
  }

  redirect(prof.role === "super_admin" ? "/super" : "/dashboard");
}

export async function logoutAction() {
  const supabase = await supabaseServer();
  await supabase.auth.signOut();
  redirect("/login");
}

export async function changeOwnPasswordAction(newPassword: string): Promise<ActionResult> {
  if (newPassword.length < 6) {
    return { ok: false, error: "Password baru minimal 6 karakter." };
  }
  const supabase = await supabaseServer();
  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function createOrgUserAction(input: {
  username: string;
  fullName: string;
  role: "admin" | "sekretaris" | "petugas";
  password: string;
}): Promise<ActionResult> {
  const me = await currentProfile();
  if (!me || me.role !== "admin" || !me.org_id || !me.organization) {
    return { ok: false, error: "Hanya Admin organisasi yang bisa membuat akun." };
  }
  const username = input.username.trim().toLowerCase();
  if (!USERNAME_RE.test(username)) {
    return { ok: false, error: "Username hanya boleh huruf kecil, angka, titik, _ atau - (3-32 karakter)." };
  }
  if (input.password.length < 6) {
    return { ok: false, error: "Password minimal 6 karakter." };
  }

  const admin = supabaseAdmin();
  const email = toAuthEmail(username, me.organization.slug);
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: input.password,
    email_confirm: true,
  });
  if (error || !data.user) {
    return { ok: false, error: error?.message ?? "Gagal membuat akun." };
  }

  const { error: profErr } = await admin.from("profiles").insert({
    id: data.user.id,
    org_id: me.org_id,
    username,
    full_name: input.fullName.trim() || username,
    role: input.role,
    active: true,
  });
  if (profErr) {
    await admin.auth.admin.deleteUser(data.user.id);
    return { ok: false, error: profErr.message };
  }

  revalidatePath("/pengguna");
  return { ok: true };
}

export async function updateOrgUserAction(input: {
  id: string;
  fullName: string;
  role: Role;
  active: boolean;
  newPassword?: string;
}): Promise<ActionResult> {
  const me = await currentProfile();
  if (!me || me.role !== "admin" || !me.org_id) {
    return { ok: false, error: "Tidak diizinkan." };
  }
  const admin = supabaseAdmin();
  const { data: target } = await admin.from("profiles").select("org_id, role").eq("id", input.id).single();
  if (!target || target.org_id !== me.org_id || target.role === "super_admin") {
    return { ok: false, error: "Akun tidak ditemukan." };
  }

  const { error } = await admin
    .from("profiles")
    .update({ full_name: input.fullName.trim(), role: input.role, active: input.active })
    .eq("id", input.id);
  if (error) return { ok: false, error: error.message };

  if (input.newPassword) {
    if (input.newPassword.length < 6) return { ok: false, error: "Password baru minimal 6 karakter." };
    const { error: pwErr } = await admin.auth.admin.updateUserById(input.id, { password: input.newPassword });
    if (pwErr) return { ok: false, error: pwErr.message };
  }

  revalidatePath("/pengguna");
  return { ok: true };
}

export async function createOrganizationAction(input: {
  slug: string;
  name: string;
  accentColor: string;
  adminUsername: string;
  adminName: string;
  adminPassword: string;
}): Promise<ActionResult> {
  const me = await currentProfile();
  if (!me || me.role !== "super_admin") {
    return { ok: false, error: "Hanya Super Admin." };
  }
  const slug = input.slug.trim().toLowerCase();
  if (!/^[a-z0-9-]{2,32}$/.test(slug)) {
    return { ok: false, error: "Kode organisasi hanya huruf kecil, angka, tanda - (2-32 karakter)." };
  }
  const username = input.adminUsername.trim().toLowerCase();
  if (!USERNAME_RE.test(username) || input.adminPassword.length < 6) {
    return { ok: false, error: "Username/password Admin tidak valid (password min. 6 karakter)." };
  }

  const admin = supabaseAdmin();
  const { data: org, error: orgErr } = await admin
    .from("organizations")
    .insert({
      slug,
      name: input.name.trim(),
      accent_color: input.accentColor || "#0D9488",
      active_weekdays: [1, 2, 3, 4, 5],
      pic_level: "XI",
    })
    .select()
    .single();
  if (orgErr || !org) return { ok: false, error: orgErr?.message ?? "Gagal membuat organisasi." };

  const { data: userRes, error: uErr } = await admin.auth.admin.createUser({
    email: toAuthEmail(username, slug),
    password: input.adminPassword,
    email_confirm: true,
  });
  if (uErr || !userRes.user) {
    await admin.from("organizations").delete().eq("id", org.id);
    return { ok: false, error: uErr?.message ?? "Gagal membuat akun admin." };
  }

  const { error: pErr } = await admin.from("profiles").insert({
    id: userRes.user.id,
    org_id: org.id,
    username,
    full_name: input.adminName.trim() || "Admin",
    role: "admin",
    active: true,
  });
  if (pErr) {
    await admin.auth.admin.deleteUser(userRes.user.id);
    await admin.from("organizations").delete().eq("id", org.id);
    return { ok: false, error: pErr.message };
  }

  // buat 2 jenis piket bawaan agar langsung siap pakai
  const { data: dts } = await admin
    .from("duty_types")
    .insert([
      {
        org_id: org.id,
        name: "Piket Gerbang",
        description: "Siswa terlambat & atribut tidak lengkap (05:00 - 09:00)",
        open_time: "05:00",
        close_time: "09:00",
        multi_select: true,
        officers_per_day: 4,
        sort: 1,
      },
      {
        org_id: org.id,
        name: "Pelanggaran Kegiatan",
        description: "Tata tertib kegiatan sekolah (24 jam)",
        open_time: null,
        close_time: null,
        multi_select: true,
        officers_per_day: 4,
        sort: 2,
      },
    ])
    .select();

  if (dts && dts.length >= 2) {
    await admin.from("violation_types").insert([
      { org_id: org.id, duty_type_id: dts[0].id, code: "T", label: "Terlambat", points: 5, sort: 1 },
      { org_id: org.id, duty_type_id: dts[0].id, code: "AT", label: "Atribut Tidak Lengkap", points: 3, sort: 2 },
      { org_id: org.id, duty_type_id: dts[1].id, code: "KG1", label: "Telat turun saat kegiatan", points: 3, sort: 1 },
      { org_id: org.id, duty_type_id: dts[1].id, code: "KG2", label: "Atribut tidak sesuai", points: 3, sort: 2 },
      { org_id: org.id, duty_type_id: dts[1].id, code: "KG3", label: "Tidak lengkap", points: 3, sort: 3 },
      { org_id: org.id, duty_type_id: dts[1].id, code: "KG4", label: "Memakai makeup", points: 2, sort: 4 },
      { org_id: org.id, duty_type_id: dts[1].id, code: "KG5", label: "Tidak memakai ciput", points: 2, sort: 5 },
      { org_id: org.id, duty_type_id: dts[1].id, code: "KG6", label: "Tidak memakai legging", points: 2, sort: 6 },
      { org_id: org.id, duty_type_id: dts[1].id, code: "KG7", label: "Rambut panjang", points: 2, sort: 7 },
    ]);
  }

  revalidatePath("/super");
  return { ok: true };
}
