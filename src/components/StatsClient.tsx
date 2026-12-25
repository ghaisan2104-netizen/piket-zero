"use client";

import { useMemo, useState } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  LineChart,
  Line,
} from "recharts";
import { AlertTriangle, FileSpreadsheet, FileText } from "lucide-react";
import { exportExcel, exportPdf } from "@/lib/exporters";
import { partsInZone } from "@/lib/time";
import { WEEKDAYS, type Group, type Organization, type Violation, type ViolationType } from "@/lib/types";

export default function StatsClient({
  org,
  violations,
  violationTypes,
  groups,
  groupSizes,
}: {
  org: Organization;
  violations: Violation[];
  violationTypes: ViolationType[];
  groups: Group[];
  groupSizes: Record<string, number>;
}) {
  const [daysRange, setDaysRange] = useState<30 | 90 | 180>(30);
  const vtMap = useMemo(() => new Map(violationTypes.map((v) => [v.id, v])), [violationTypes]);

  const scoped = useMemo(() => {
    const cutoff = Date.now() - daysRange * 86400_000;
    return violations.filter((v) => new Date(v.recorded_at).getTime() >= cutoff);
  }, [violations, daysRange]);

  // Tren harian
  const dailyTrend = useMemo(() => {
    const map = new Map<string, number>();
    for (const v of scoped) {
      const d = partsInZone(new Date(v.recorded_at), org.timezone).date.slice(5);
      map.set(d, (map.get(d) ?? 0) + 1);
    }
    return [...map.entries()].sort().map(([date, count]) => ({ date, count }));
  }, [scoped, org.timezone]);

  // Top pelanggar + peringatan siswa berulang (>= 3x)
  const topStudents = useMemo(() => {
    const map = new Map<string, { name: string; group: string; count: number; points: number }>();
    for (const v of scoped) {
      const key = `${v.member_name.toLowerCase()}|${v.group_name ?? ""}`;
      const cur = map.get(key) ?? { name: v.member_name, group: v.group_name ?? "-", count: 0, points: 0 };
      cur.count++;
      for (const id of v.violation_type_ids) cur.points += vtMap.get(id)?.points ?? 0;
      map.set(key, cur);
    }
    return [...map.values()].sort((a, b) => b.count - a.count || b.points - a.points);
  }, [scoped, vtMap]);

  const repeatOffenders = useMemo(() => topStudents.filter((s) => s.count >= 3), [topStudents]);

  // Perbandingan per kelas (normalisasi per 100 siswa)
  const classStats = useMemo(() => {
    const map = new Map<string, number>();
    for (const v of scoped) {
      const g = v.group_name || "Tanpa Kelas";
      map.set(g, (map.get(g) ?? 0) + 1);
    }
    return groups
      .map((g) => {
        const count = map.get(g.name) ?? 0;
        const size = groupSizes[g.name] || 0;
        const per100 = size > 0 ? Number(((count / size) * 100).toFixed(1)) : count;
        return { name: g.name, count, size, per100 };
      })
      .sort((a, b) => b.per100 - a.per100);
  }, [scoped, groups, groupSizes]);

  // Kategori terbanyak
  const categoryStats = useMemo(() => {
    const map = new Map<string, number>();
    for (const v of scoped) {
      for (const id of v.violation_type_ids) {
        const label = vtMap.get(id)?.code || vtMap.get(id)?.label || "Lainnya";
        map.set(label, (map.get(label) ?? 0) + 1);
      }
    }
    return [...map.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
  }, [scoped, vtMap]);

  // Heatmap hari x jam (05:00 - 15:00)
  const hours = [5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
  const heatmap = useMemo(() => {
    const grid = new Map<string, number>();
    let max = 1;
    for (const v of scoped) {
      const p = partsInZone(new Date(v.recorded_at), org.timezone);
      const h = Number(p.time.slice(0, 2));
      const key = `${p.weekday}:${h}`;
      const val = (grid.get(key) ?? 0) + 1;
      grid.set(key, val);
      if (val > max) max = val;
    }
    return { grid, max };
  }, [scoped, org.timezone]);

  function exportReport() {
    return {
      title: `Laporan Analisis Pelanggaran (${daysRange} Hari) — ${org.name}`,
      subtitle: `Total catatan: ${scoped.length} · Siswa berulang (≥3x): ${repeatOffenders.length}`,
      columns: ["#", "Nama Siswa", "Kelas", "Jumlah Kejadian", "Total Poin", "Status"],
      rows: topStudents.map((s, i) => [
        i + 1,
        s.name,
        s.group,
        s.count,
        s.points,
        s.count >= 3 ? "Perlu Pembinaan" : "Normal",
      ]),
      fileName: `analisis-piket-${daysRange}hari`,
    };
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Statistik &amp; Analisis Data</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Ringkasan tren, siswa berulang, perbandingan per 100 siswa, dan pola waktu rawan.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            className="input w-auto text-sm"
            value={daysRange}
            onChange={(e) => setDaysRange(Number(e.target.value) as 30 | 90 | 180)}
          >
            <option value={30}>30 Hari Terakhir</option>
            <option value={90}>90 Hari Terakhir</option>
            <option value={180}>180 Hari Terakhir</option>
          </select>
          <button onClick={() => exportExcel(exportReport())} className="btn btn-ghost text-xs">
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" /> Excel
          </button>
          <button onClick={() => exportPdf(exportReport())} className="btn btn-ghost text-xs">
            <FileText className="w-4 h-4 text-rose-600" /> PDF
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="card p-4">
          <div className="text-xs font-semibold uppercase text-[var(--text-muted)]">Total Kejadian</div>
          <div className="text-3xl font-extrabold text-[var(--accent)] mt-1">{scoped.length}</div>
        </div>
        <div className="card p-4">
          <div className="text-xs font-semibold uppercase text-[var(--text-muted)]">Siswa Unik</div>
          <div className="text-3xl font-extrabold mt-1">{topStudents.length}</div>
        </div>
        <div className="card p-4">
          <div className="text-xs font-semibold uppercase text-[var(--text-muted)]">Siswa Berulang (≥3x)</div>
          <div className="text-3xl font-extrabold text-[var(--warn)] mt-1">{repeatOffenders.length}</div>
        </div>
        <div className="card p-4">
          <div className="text-xs font-semibold uppercase text-[var(--text-muted)]">Kelas Tertinggi</div>
          <div className="text-xl font-extrabold mt-2 truncate">{classStats[0]?.name ?? "-"}</div>
          <div className="text-xs text-[var(--text-muted)]">{classStats[0]?.per100 ?? 0} per 100 siswa</div>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="card p-5 space-y-3">
          <h2 className="font-bold text-base">Tren Pelanggaran Harian</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={dailyTrend}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Line type="monotone" dataKey="count" stroke="#0d9488" strokeWidth={2.5} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="card p-5 space-y-3">
          <h2 className="font-bold text-base">Kategori Pelanggaran Terbanyak</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categoryStats.slice(0, 8)}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#0d9488" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Class Rate per 100 Students */}
      <section className="card p-5 space-y-3">
        <h2 className="font-bold text-base">Perbandingan Kelas (per 100 Siswa)</h2>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={classStats.slice(0, 18)}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
              <XAxis dataKey="name" tick={{ fontSize: 10 }} interval={0} angle={-30} textAnchor="end" height={60} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="per100" name="Per 100 Siswa" fill="#0f766e" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Day x Hour Heatmap */}
      <section className="card p-5 space-y-3 overflow-x-auto">
        <h2 className="font-bold text-base">Pola Waktu Rawan (Hari × Jam)</h2>
        <table className="w-full text-xs border-separate border-spacing-1 min-w-[540px]">
          <thead>
            <tr>
              <th className="text-left text-[var(--text-muted)] w-20">Hari</th>
              {hours.map((h) => (
                <th key={h} className="text-center text-[var(--text-muted)] font-mono">
                  {String(h).padStart(2, "0")}:00
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[1, 2, 3, 4, 5].map((wd) => (
              <tr key={wd}>
                <td className="font-semibold pr-2">{WEEKDAYS[wd]}</td>
                {hours.map((h) => {
                  const val = heatmap.grid.get(`${wd}:${h}`) ?? 0;
                  const ratio = val / heatmap.max;
                  const bg =
                    val === 0
                      ? "var(--surface-muted)"
                      : `rgba(13, 148, 136, ${0.2 + ratio * 0.78})`;
                  return (
                    <td
                      key={h}
                      className="text-center py-2.5 rounded-lg font-mono font-semibold"
                      style={{ background: bg, color: ratio > 0.55 ? "#fff" : "var(--text)" }}
                      title={`${WEEKDAYS[wd]} ${h}:00 — ${val} kejadian`}
                    >
                      {val || ""}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {/* Repeat Offenders Alert Table */}
      <section className="card overflow-hidden">
        <div className="p-4 border-b border-[var(--border)] flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-[var(--warn)]" />
          <h2 className="font-bold text-base">Top Pelanggar &amp; Peringatan Berulang (≥3x)</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase text-[var(--text-muted)] border-b border-[var(--border)] bg-[var(--surface-muted)]/50">
                <th className="p-3">#</th>
                <th className="p-3">Nama</th>
                <th className="p-3">Kelas</th>
                <th className="p-3 text-center">Jumlah</th>
                <th className="p-3 text-center">Poin</th>
                <th className="p-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {topStudents.slice(0, 20).map((s, i) => (
                <tr key={`${s.name}-${s.group}`} className="border-b border-[var(--border)]/50">
                  <td className="p-3 text-[var(--text-muted)]">{i + 1}</td>
                  <td className="p-3 font-semibold">{s.name}</td>
                  <td className="p-3">{s.group}</td>
                  <td className="p-3 text-center font-bold">{s.count}</td>
                  <td className="p-3 text-center">{s.points}</td>
                  <td className="p-3">
                    {s.count >= 3 ? (
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[var(--danger-soft)] text-[var(--danger)]">
                        Perlu Pembinaan
                      </span>
                    ) : (
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[var(--surface-muted)] text-[var(--text-muted)]">
                        Pantau
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {topStudents.length === 0 && (
            <div className="p-8 text-center text-sm text-[var(--text-muted)]">Belum ada data pelanggaran untuk dianalisis.</div>
          )}
        </div>
      </section>
    </div>
  );
}
