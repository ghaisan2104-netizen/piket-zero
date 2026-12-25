"use client";

import { useState } from "react";
import { Building2, Plus, CheckCircle2 } from "lucide-react";
import { createOrganizationAction } from "@/app/actions/auth";
import type { Organization } from "@/lib/types";

export default function SuperClient({ organizations }: { organizations: Organization[] }) {
  const [form, setForm] = useState({
    slug: "",
    name: "",
    accentColor: "#0D9488",
    adminUsername: "admin",
    adminName: "Admin Organisasi",
    adminPassword: "",
  });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function onCreate(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    setErr(null);
    const res = await createOrganizationAction(form);
    setBusy(false);
    if (!res.ok) return setErr(res.error ?? "Gagal membuat organisasi.");
    setMsg(`Organisasi "${form.name}" berhasil dibuat beserta akun Admin "${form.adminUsername}".`);
    setForm({ ...form, slug: "", name: "", adminPassword: "" });
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">Panel Super Admin</h1>
        <p className="text-sm text-[var(--text-muted)]">
          Buat organisasi baru (sekolah, ekskul, komunitas) beserta akun Admin pertamanya.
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
          <Plus className="w-4 h-4 text-[var(--accent)]" /> Tambah Organisasi Baru
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <input
            className="input"
            placeholder="Kode organisasi (mis. smkn6)"
            required
            value={form.slug}
            onChange={(e) => setForm({ ...form, slug: e.target.value })}
          />
          <input
            className="input md:col-span-2"
            placeholder="Nama organisasi (mis. SMKN 6 Kota Tangerang Selatan)"
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
          <input
            className="input"
            placeholder="Username Admin"
            required
            value={form.adminUsername}
            onChange={(e) => setForm({ ...form, adminUsername: e.target.value })}
          />
          <input
            className="input"
            placeholder="Nama Lengkap Admin"
            value={form.adminName}
            onChange={(e) => setForm({ ...form, adminName: e.target.value })}
          />
          <input
            className="input"
            type="password"
            placeholder="Password Admin (min. 6)"
            required
            value={form.adminPassword}
            onChange={(e) => setForm({ ...form, adminPassword: e.target.value })}
          />
        </div>
        <button type="submit" disabled={busy} className="btn btn-primary">
          <Building2 className="w-4 h-4" /> {busy ? "Membuat..." : "Buat Organisasi"}
        </button>
      </form>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {organizations.map((org) => (
          <div key={org.id} className="card p-5 space-y-2">
            <div className="flex items-center gap-3">
              <div
                className="w-10 h-10 rounded-xl text-white font-extrabold flex items-center justify-center text-sm"
                style={{ backgroundColor: org.accent_color }}
              >
                {org.name.slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="font-bold truncate">{org.name}</div>
                <div className="font-mono text-xs text-[var(--text-muted)]">kode: {org.slug}</div>
              </div>
            </div>
          </div>
        ))}
        {organizations.length === 0 && (
          <p className="text-sm text-[var(--text-muted)]">Belum ada organisasi terdaftar.</p>
        )}
      </div>
    </div>
  );
}
