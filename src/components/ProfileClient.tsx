"use client";

import { useState } from "react";
import { Sun, Moon, KeyRound, CheckCircle2, LogOut } from "lucide-react";
import { changeOwnPasswordAction, logoutAction } from "@/app/actions/auth";
import { ROLE_LABEL, type Profile } from "@/lib/types";

export default function ProfileClient({ profile }: { profile: Profile }) {
  const [pw, setPw] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function setTheme(mode: "light" | "dark" | "system") {
    if (mode === "system") {
      localStorage.removeItem("pz-theme");
      const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
      document.documentElement.dataset.theme = prefersDark ? "dark" : "light";
    } else {
      localStorage.setItem("pz-theme", mode);
      document.documentElement.dataset.theme = mode;
    }
  }

  function setTextSize(size: string) {
    document.documentElement.style.fontSize = size;
    localStorage.setItem("pz-text-size", size);
  }

  async function onChangePw(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    setMsg(null);
    const res = await changeOwnPasswordAction(pw);
    setBusy(false);
    if (!res.ok) return setErr(res.error ?? "Gagal mengubah password.");
    setMsg("Password berhasil diperbarui.");
    setPw("");
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">Profil &amp; Tampilan</h1>
        <p className="text-sm text-[var(--text-muted)]">
          {profile.full_name || profile.username} · <b>{ROLE_LABEL[profile.role]}</b>
          {profile.organization ? ` · ${profile.organization.name}` : ""}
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

      <section className="card p-5 space-y-4">
        <h2 className="font-bold text-base">Preferensi Tampilan</h2>
        <div className="space-y-2">
          <div className="text-xs font-semibold uppercase text-[var(--text-muted)]">Mode Tema</div>
          <div className="flex flex-wrap gap-2">
            <button onClick={() => setTheme("light")} className="btn btn-ghost text-xs">
              <Sun className="w-4 h-4" /> Terang
            </button>
            <button onClick={() => setTheme("dark")} className="btn btn-ghost text-xs">
              <Moon className="w-4 h-4" /> Gelap
            </button>
            <button onClick={() => setTheme("system")} className="btn btn-ghost text-xs">
              Ikuti Sistem
            </button>
          </div>
        </div>
        <div className="space-y-2">
          <div className="text-xs font-semibold uppercase text-[var(--text-muted)]">Ukuran Teks</div>
          <div className="flex flex-wrap gap-2">
            {[
              { label: "Kecil", size: "14px" },
              { label: "Normal", size: "16px" },
              { label: "Besar", size: "17.5px" },
            ].map((s) => (
              <button key={s.label} onClick={() => setTextSize(s.size)} className="btn btn-ghost text-xs">
                {s.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      <form onSubmit={onChangePw} className="card p-5 space-y-3">
        <h2 className="font-bold text-base flex items-center gap-2">
          <KeyRound className="w-4 h-4 text-[var(--accent)]" /> Ganti Password
        </h2>
        <input
          type="password"
          className="input max-w-sm"
          placeholder="Password baru (min. 6 karakter)"
          value={pw}
          onChange={(e) => setPw(e.target.value)}
          required
        />
        <div>
          <button type="submit" disabled={busy} className="btn btn-primary text-sm">
            {busy ? "Menyimpan..." : "Simpan Password"}
          </button>
        </div>
      </form>

      <form action={logoutAction}>
        <button type="submit" className="btn btn-danger">
          <LogOut className="w-4 h-4" /> Keluar dari Akun
        </button>
      </form>
    </div>
  );
}
