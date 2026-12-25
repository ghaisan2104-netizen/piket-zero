"use client";

import { useActionState } from "react";
import { LogIn, ShieldCheck } from "lucide-react";
import { loginAction } from "@/app/actions/auth";

export default function LoginForm() {
  const [state, action, pending] = useActionState(loginAction, null);

  return (
    <form action={action} className="space-y-4">
      <div>
        <label className="block text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)] mb-1.5">
          Kode Organisasi
        </label>
        <input
          name="orgSlug"
          type="text"
          placeholder="contoh: smkn6 (kosongkan jika Super Admin)"
          className="input"
          autoCapitalize="none"
          autoCorrect="off"
        />
      </div>

      <div>
        <label className="block text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)] mb-1.5">
          Username
        </label>
        <input
          name="username"
          type="text"
          placeholder="masukkan username"
          className="input"
          required
          autoCapitalize="none"
          autoCorrect="off"
          autoComplete="username"
        />
      </div>

      <div>
        <label className="block text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)] mb-1.5">
          Password
        </label>
        <input
          name="password"
          type="password"
          placeholder="masukkan password"
          className="input"
          required
          autoComplete="current-password"
        />
      </div>

      {state?.error && (
        <div className="rounded-xl bg-[var(--danger-soft)] text-[var(--danger)] px-3.5 py-2.5 text-sm font-medium">
          {state.error}
        </div>
      )}

      <button type="submit" disabled={pending} className="btn btn-primary w-full py-3 text-sm">
        <LogIn className="w-4 h-4" />
        {pending ? "Memproses..." : "Masuk ke Piket Zero"}
      </button>

      <div className="flex items-center justify-center gap-1.5 text-xs text-[var(--text-muted)] pt-2">
        <ShieldCheck className="w-3.5 h-3.5 text-[var(--accent)]" />
        Akun dibuat &amp; dikelola oleh Admin organisasi
      </div>
    </form>
  );
}
