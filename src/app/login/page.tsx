import LoginForm from "@/components/LoginForm";

export default function LoginPage() {
  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-teal-50 via-[var(--bg)] to-slate-100 dark:from-slate-950 dark:via-[#0b1120] dark:to-teal-950/30">
      <div className="w-full max-w-md card p-7 md:p-8 shadow-sm">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-12 h-12 rounded-2xl bg-[var(--accent)] text-white flex items-center justify-center font-extrabold text-lg shadow-sm">
            PZ
          </div>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">
              Piket <span className="text-[var(--accent)]">Zero</span>
            </h1>
            <p className="text-xs text-[var(--text-muted)]">
              Sistem Piket Digital &amp; Analisis Pelanggaran
            </p>
          </div>
        </div>

        <LoginForm />

        <p className="text-center text-xs text-[var(--text-muted)] mt-6">
          Multi-organisasi · Realtime · Offline Ready (PWA)
        </p>
      </div>
    </div>
  );
}
