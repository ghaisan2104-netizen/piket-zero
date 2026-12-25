"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import {
  LayoutDashboard,
  PlusCircle,
  History,
  BarChart3,
  CalendarClock,
  Users,
  UserCog,
  Settings,
  UserCircle,
  Building2,
  LogOut,
  Sun,
  Moon,
  Wifi,
  WifiOff,
  CloudUpload,
} from "lucide-react";
import { logoutAction } from "@/app/actions/auth";
import { flushQueue, onQueueChange, queued } from "@/lib/offline-queue";
import { ROLE_LABEL, type Profile } from "@/lib/types";

interface NavItem {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  roles: Profile["role"][];
}

const NAV: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, roles: ["admin", "sekretaris", "petugas"] },
  { href: "/input", label: "Input", icon: PlusCircle, roles: ["admin", "petugas"] },
  { href: "/riwayat", label: "Riwayat", icon: History, roles: ["admin", "sekretaris", "petugas"] },
  { href: "/statistik", label: "Analisis", icon: BarChart3, roles: ["admin", "sekretaris", "petugas"] },
  { href: "/jadwal", label: "Jadwal", icon: CalendarClock, roles: ["admin", "sekretaris"] },
  { href: "/anggota", label: "Anggota", icon: Users, roles: ["admin"] },
  { href: "/pengguna", label: "Pengguna", icon: UserCog, roles: ["admin"] },
  { href: "/pengaturan", label: "Pengaturan", icon: Settings, roles: ["admin"] },
  { href: "/super", label: "Organisasi", icon: Building2, roles: ["super_admin"] },
  { href: "/profil", label: "Profil", icon: UserCircle, roles: ["super_admin", "admin", "sekretaris", "petugas"] },
];

export default function AppShell({ profile, children }: { profile: Profile; children: ReactNode }) {
  const pathname = usePathname();
  const [dark, setDark] = useState(false);
  const [online, setOnline] = useState(true);
  const [pending, setPending] = useState(0);
  const [syncing, setSyncing] = useState(false);

  const items = NAV.filter((n) => n.roles.includes(profile.role));
  const mobileItems = items.slice(0, 5);
  const org = profile.organization;

  useEffect(() => {
    setDark(document.documentElement.dataset.theme === "dark");
    setOnline(navigator.onLine);
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }

    const refreshCount = () => queued().then((q) => setPending(q.length)).catch(() => undefined);
    refreshCount();
    const unsub = onQueueChange(refreshCount);

    const onOnline = async () => {
      setOnline(true);
      setSyncing(true);
      await flushQueue().catch(() => undefined);
      setSyncing(false);
      refreshCount();
    };
    const onOffline = () => setOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      unsub();
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  function toggleTheme() {
    const next = !dark;
    setDark(next);
    document.documentElement.dataset.theme = next ? "dark" : "light";
    localStorage.setItem("pz-theme", next ? "dark" : "light");
  }

  async function manualSync() {
    if (!online || syncing) return;
    setSyncing(true);
    await flushQueue().catch(() => undefined);
    setSyncing(false);
  }

  return (
    <div
      className="min-h-screen flex flex-col md:flex-row"
      style={org?.accent_color ? ({ "--accent": org.accent_color } as React.CSSProperties) : undefined}
    >
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 border-r border-[var(--border)] bg-[var(--surface)] z-30">
        <div className="h-16 px-5 flex items-center gap-3 border-b border-[var(--border)]">
          {org?.logo_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={org.logo_url} alt={org.name} className="w-9 h-9 rounded-xl object-cover border border-[var(--border)]" />
          ) : (
            <div className="w-9 h-9 rounded-xl bg-[var(--accent)] text-white flex items-center justify-center font-extrabold text-sm">
              PZ
            </div>
          )}
          <div className="min-w-0">
            <div className="font-bold text-sm leading-tight truncate">{org?.name ?? "Piket Zero"}</div>
            <div className="text-xs text-[var(--text-muted)] truncate">
              {profile.full_name || profile.username} · {ROLE_LABEL[profile.role]}
            </div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {items.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href || pathname.startsWith(item.href + "/");
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                  active
                    ? "bg-[var(--accent-soft)] text-[var(--accent-text)] font-semibold"
                    : "text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--text)]"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-3 border-t border-[var(--border)] space-y-2">
          <div className="flex items-center justify-between px-3 py-1.5 text-xs text-[var(--text-muted)]">
            <span className="inline-flex items-center gap-1.5">
              {online ? <Wifi className="w-3.5 h-3.5 text-emerald-500" /> : <WifiOff className="w-3.5 h-3.5 text-amber-500" />}
              {online ? "Online" : "Offline"}
            </span>
            <button onClick={toggleTheme} className="p-1.5 rounded-lg hover:bg-[var(--surface-muted)]" title="Ganti tema">
              {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
          {pending > 0 && (
            <button onClick={manualSync} className="w-full btn btn-ghost text-xs py-2">
              <CloudUpload className="w-4 h-4 text-amber-500" />
              {syncing ? "Menyinkronkan..." : `${pending} antrean offline`}
            </button>
          )}
          <form action={logoutAction}>
            <button type="submit" className="w-full btn btn-ghost text-sm justify-start">
              <LogOut className="w-4 h-4" />
              Keluar
            </button>
          </form>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 md:pl-64 flex flex-col min-h-screen">
        {/* Mobile Top Bar */}
        <header className="md:hidden sticky top-0 z-20 h-14 px-4 flex items-center justify-between border-b border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[var(--accent)] text-white flex items-center justify-center font-extrabold text-xs shrink-0">
              PZ
            </div>
            <div className="truncate font-bold text-sm">{org?.name ?? "Piket Zero"}</div>
          </div>
          <div className="flex items-center gap-1.5">
            {pending > 0 && (
              <button onClick={manualSync} className="px-2 py-1 rounded-lg bg-[var(--warn-soft)] text-[var(--warn)] text-xs font-semibold">
                {pending} antrean
              </button>
            )}
            <span className="p-1.5" title={online ? "Online" : "Offline"}>
              {online ? <Wifi className="w-4 h-4 text-emerald-500" /> : <WifiOff className="w-4 h-4 text-amber-500" />}
            </span>
            <button onClick={toggleTheme} className="p-1.5 rounded-lg hover:bg-[var(--surface-muted)]" title="Ganti tema">
              {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 md:p-6 lg:p-8 pb-24 md:pb-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Nav */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur px-2 py-1.5 flex items-center justify-around">
        {mobileItems.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href || pathname.startsWith(item.href + "/");
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center gap-0.5 px-2.5 py-1 rounded-xl text-[11px] font-medium ${
                active ? "text-[var(--accent-text)] font-semibold" : "text-[var(--text-muted)]"
              }`}
            >
              <Icon className="w-5 h-5" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
