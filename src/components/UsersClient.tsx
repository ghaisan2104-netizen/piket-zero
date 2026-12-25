"use client";

import { useState } from "react";
import { UserPlus, KeyRound, CheckCircle2 } from "lucide-react";
import { createOrgUserAction, updateOrgUserAction } from "@/app/actions/auth";
import { ROLE_LABEL, type Profile } from "@/lib/types";

export default function UsersClient({ users, orgSlug }: { users: Profile[]; orgSlug: string }) {
  const [form, setForm] = useState({
    username: "",
    fullName: "",
    role: "petugas" as "admin" | "sekretaris" | "petugas",
    password: "",
  });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [resetId, setResetId] = useState<string | null>(null);
  const [resetPw, setResetPw] = useState("");

  async function onCreate(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    setMsg(null);
    const res = await createOrgUserAction(form);
    setBusy(false);
    if (!res.ok) return setErr(res.error ?? "Gagal membuat akun.");
    setMsg(`Akun "${form.username}" berhasil dibuat.`);
    setForm({ username: "", fullName: "", role: "petugas", password: "" });
  }

  async function toggleActive(u: Profile) {
    const res = await updateOrgUserAction({
      id: u.id,
      fullName: u.full_name ?? u.username,
      role: u.role,
      active: !u.active,
    });
    if (!res.ok) setErr(res.error ?? "Gagal mengubah status.");
  }

  async function doReset(u: Profile) {
    if (resetPw.length < 6) return setErr("Password baru minimal 6 karakter.");
    const res = await updateOrgUserAction({
      id: u.id,
      fullName: u.full_name ?? u.username,
      role: u.role,
      active: u.active,
      newPassword: resetPw,
    });
    if (!res.ok) return setErr(res.error ?? "Gagal reset password.");
    setMsg(`Password "${u.username}" diperbarui.`);
    setResetId(null);
    setResetPw("");
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">Manajemen Pengguna</h1>
        <p className="text-sm text-[var(--text-muted)]">
          Kode login organisasi Anda: <span className="font-mono font-bold text-[var(--text)]">{orgSlug}</span>
        </p>
      </div>

      {msg && (
        <div className="rounded-xl bg-[var(--accent-soft)] text-[var(--accent-text)] px-4 py-2.5 text-sm font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" /> {msg}
        </div>
      )}
      {err && (
        <div className="rounded-xl bg-[var(--danger-soft)] text-[var(--danger)] px-4 py-2.5 text-sm font-semibold">
          {err}
        </div>
      )}

      <form onSubmit={onCreate} className="card p-5 space-y-4">
        <h2 className="font-bold text-base flex items-center gap-2">
          <UserPlus className="w-4 h-4 text-[var(--accent)]" /> Buat Akun Baru
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <input
            className="input"
            placeholder="username (huruf kecil)"
            required
            value={form.username}
            onChange={(e) => setForm({ ...form, username: e.target.value })}
          />
          <input
            className="input"
            placeholder="Nama lengkap"
            value={form.fullName}
            onChange={(e) => setForm({ ...form, fullName: e.target.value })}
          />
          <select
            className="input"
            value={form.role}
            onChange={(e) => setForm({ ...form, role: e.target.value as "admin" | "sekretaris" | "petugas" })}
          >
            <option value="petugas">Petugas</option>
            <option value="sekretaris">Sekretaris</option>
            <option value="admin">Admin</option>
          </select>
          <input
            className="input"
            type="password"
            placeholder="Password (min. 6)"
            required
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
          />
        </div>
        <button type="submit" disabled={busy} className="btn btn-primary">
          <UserPlus className="w-4 h-4" /> {busy ? "Menyimpan..." : "Buat Akun"}
        </button>
      </form>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs uppercase text-[var(--text-muted)] border-b border-[var(--border)]">
              <th className="p-3.5">Username</th>
              <th className="p-3.5">Nama</th>
              <th className="p-3.5">Peran</th>
              <th className="p-3.5">Status</th>
              <th className="p-3.5 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="border-b border-[var(--border)]/60">
                <td className="p-3.5 font-mono text-xs font-semibold">{u.username}</td>
                <td className="p-3.5 font-medium">{u.full_name || "-"}</td>
                <td className="p-3.5">
                  <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-[var(--accent-soft)] text-[var(--accent-text)]">
                    {ROLE_LABEL[u.role]}
                  </span>
                </td>
                <td className="p-3.5">
                  <span
                    className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                      u.active ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400" : "bg-[var(--danger-soft)] text-[var(--danger)]"
                    }`}
                  >
                    {u.active ? "Aktif" : "Nonaktif"}
                  </span>
                </td>
                <td className="p-3.5 text-right space-x-2 whitespace-nowrap">
                  {resetId === u.id ? (
                    <span className="inline-flex items-center gap-1.5">
                      <input
                        type="password"
                        className="input py-1 px-2 text-xs w-32"
                        placeholder="Password baru"
                        value={resetPw}
                        onChange={(e) => setResetPw(e.target.value)}
                      />
                      <button onClick={() => doReset(u)} className="btn btn-primary py-1 px-2.5 text-xs">Simpan</button>
                      <button onClick={() => { setResetId(null); setResetPw(""); }} className="btn btn-ghost py-1 px-2 text-xs">Batal</button>
                    </span>
                  ) : (
                    <>
                      <button onClick={() => setResetId(u.id)} className="btn btn-ghost py-1 px-2.5 text-xs">
                        <KeyRound className="w-3.5 h-3.5" /> Reset
                      </button>
                      <button onClick={() => toggleActive(u)} className="btn btn-ghost py-1 px-2.5 text-xs">
                        {u.active ? "Nonaktifkan" : "Aktifkan"}
                      </button>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
