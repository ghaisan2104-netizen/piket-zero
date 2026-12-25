"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  Clock,
  FileSpreadsheet,
  FileText,
  PlusCircle,
  Search,
  Trash2,
  Users,
  CalendarCheck2,
} from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { exportExcel, exportPdf } from "@/lib/exporters";
import { formatDateLong, formatTime, partsInZone } from "@/lib/time";
import type {
  DutyType,
  Group,
  Member,
  Organization,
  Role,
  Schedule,
  Violation,
  ViolationType,
} from "@/lib/types";

interface AttendanceRow {
  member_id: string;
  status: "hadir" | "izin" | "sakit" | "alpa";
}

export default function DashboardClient({
  org,
  role,
  dutyTypes,
  violationTypes,
  groups,
  initialViolations,
  schedules,
  officers,
  initialAttendance,
}: {
  org: Organization;
  role: Role;
  dutyTypes: DutyType[];
  violationTypes: ViolationType[];
  groups: Group[];
  initialViolations: Violation[];
  schedules: Schedule[];
  officers: Member[];
  initialAttendance: AttendanceRow[];
}) {
  const supabase = supabaseBrowser();
  const [violations, setViolations] = useState(initialViolations);
  const [attendance, setAttendance] = useState<Map<string, AttendanceRow["status"]>>(
    () => new Map(initialAttendance.map((a) => [a.member_id, a.status])),
  );
  const [realtimeOk, setRealtimeOk] = useState(false);
  const [now, setNow] = useState<Date | null>(null);
  const [search, setSearch] = useState("");
  const [filterDuty, setFilterDuty] = useState("all");
  const [filterGroup, setFilterGroup] = useState("all");

  const vtMap = useMemo(() => new Map(violationTypes.map((v) => [v.id, v])), [violationTypes]);
  const dtMap = useMemo(() => new Map(dutyTypes.map((d) => [d.id, d])), [dutyTypes]);
  const officerMap = useMemo(() => new Map(officers.map((m) => [m.id, m])), [officers]);

  const today = useMemo(() => partsInZone(now ?? new Date(), org.timezone), [now, org.timezone]);
  const todaySchedules = useMemo(
    () => schedules.filter((s) => s.weekday === today.weekday),
    [schedules, today.weekday],
  );
  const todayOfficerIds = useMemo(() => {
    const ids = new Set<string>();
    todaySchedules.forEach((s) => {
      if (s.pic_member_id) ids.add(s.pic_member_id);
      s.officer_member_ids.forEach((id) => ids.add(id));
    });
    return [...ids];
  }, [todaySchedules]);

  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 1000);
    const channel = supabase
      .channel(`org-${org.id}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "violations", filter: `org_id=eq.${org.id}` },
        (payload: { new: unknown }) => {
          setViolations((prev) => {
            const row = payload.new as Violation;
            return prev.some((x) => x.id === row.id) ? prev : [row, ...prev];
          });
        },
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "violations", filter: `org_id=eq.${org.id}` },
        (payload: { new: unknown }) => {
          const row = payload.new as Violation;
          setViolations((prev) => prev.map((x) => (x.id === row.id ? row : x)));
        },
      )
      .on(
        "postgres_changes",
        { event: "DELETE", schema: "public", table: "violations", filter: `org_id=eq.${org.id}` },
        (payload: { old: unknown }) => {
          const old = payload.old as { id: string };
          setViolations((prev) => prev.filter((x) => x.id !== old.id));
        },
      )
      .subscribe((status: string) => setRealtimeOk(status === "SUBSCRIBED"));

    return () => {
      clearInterval(t);
      supabase.removeChannel(channel);
    };
  }, [org.id, supabase]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return violations.filter((v) => {
      if (filterDuty !== "all" && v.duty_type_id !== filterDuty) return false;
      if (filterGroup !== "all" && v.group_name !== filterGroup) return false;
      if (q && !v.member_name.toLowerCase().includes(q) && !(v.group_name ?? "").toLowerCase().includes(q)) return false;
      return true;
    });
  }, [violations, search, filterDuty, filterGroup]);

  const canEdit = role === "admin" || role === "sekretaris";
  const canInput = role === "admin" || role === "petugas";

  async function removeRow(id: string) {
    if (!confirm("Hapus catatan pelanggaran ini?")) return;
    const { error } = await supabase.from("violations").delete().eq("id", id);
    if (!error) setViolations((prev) => prev.filter((x) => x.id !== id));
  }

  async function setStatus(memberId: string, status: AttendanceRow["status"]) {
    const date = partsInZone(new Date(), org.timezone).date;
    setAttendance((prev) => new Map(prev).set(memberId, status));
    await supabase
      .from("officer_attendance")
      .upsert({ org_id: org.id, member_id: memberId, date, status }, { onConflict: "org_id,member_id,date" });
  }

  const labelList = (ids: string[]) =>
    ids.map((id) => vtMap.get(id)?.code || vtMap.get(id)?.label || "?").join(", ");

  function buildExportTable() {
    return {
      title: `Rekap Pelanggaran Hari Ini — ${org.name}`,
      subtitle: formatDateLong(new Date(), org.timezone),
      columns: ["#", "Nama", "Kelas", "Jenis Piket", "Pelanggaran", "Keterangan", "Waktu"],
      rows: filtered.map((v, i) => [
        i + 1,
        v.member_name,
        v.group_name ?? "-",
        dtMap.get(v.duty_type_id)?.name ?? "-",
        labelList(v.violation_type_ids),
        v.note ?? "-",
        formatTime(v.recorded_at, org.timezone),
      ]),
      fileName: `piket-zero-hari-ini-${today.date}`,
    };
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full bg-[var(--accent-soft)] text-[var(--accent-text)] mb-2">
            <Activity className="w-3.5 h-3.5" />
            {realtimeOk ? "Realtime Aktif" : "Menghubungkan..."}
          </div>
          <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight">Dashboard Hari Ini</h1>
          <p className="text-sm text-[var(--text-muted)]">
            {now ? formatDateLong(now, org.timezone) : org.name}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="card px-4 py-2.5 flex items-center gap-2 font-mono text-lg font-semibold">
            <Clock className="w-4 h-4 text-[var(--accent)]" />
            {now ? today.time : "--:--:--"}
          </div>
          {canInput && (
            <Link href="/input" className="btn btn-primary py-3">
              <PlusCircle className="w-4 h-4" /> Input Data
            </Link>
          )}
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
        <div className="card p-4">
          <div className="text-xs font-semibold text-[var(--text-muted)] uppercase">Total Hari Ini</div>
          <div className="text-3xl font-extrabold mt-1 text-[var(--accent)]">{violations.length}</div>
          <div className="text-xs text-[var(--text-muted)] mt-1">Catatan pelanggaran</div>
        </div>
        {dutyTypes.slice(0, 3).map((dt) => {
          const count = violations.filter((v) => v.duty_type_id === dt.id).length;
          return (
            <div key={dt.id} className="card p-4">
              <div className="text-xs font-semibold text-[var(--text-muted)] uppercase truncate">{dt.name}</div>
              <div className="text-3xl font-extrabold mt-1">{count}</div>
              <div className="text-xs text-[var(--text-muted)] mt-1">
                {dt.open_time && dt.close_time ? `${dt.open_time.slice(0, 5)}–${dt.close_time.slice(0, 5)}` : "24 jam"}
              </div>
            </div>
          );
        })}
      </div>

      {/* Schedule & Attendance */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="card p-5 space-y-3">
          <h2 className="font-bold text-base flex items-center gap-2">
            <Users className="w-4 h-4 text-[var(--accent)]" /> Petugas Piket Hari Ini
          </h2>
          {todaySchedules.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)]">
              Jadwal hari ini belum diisi. Sekretaris/Admin dapat mengaturnya di menu Jadwal.
            </p>
          ) : (
            <div className="space-y-3">
              {todaySchedules.map((s) => (
                <div key={s.id} className="p-3 rounded-xl bg-[var(--surface-muted)]/70 border border-[var(--border)]">
                  <div className="text-xs font-bold uppercase text-[var(--accent-text)] mb-1">
                    {dtMap.get(s.duty_type_id)?.name ?? "Piket"}
                  </div>
                  {s.pic_member_id && (
                    <div className="text-xs mb-1">
                      <span className="text-[var(--text-muted)]">PJ:</span>{" "}
                      <b>{officerMap.get(s.pic_member_id)?.name ?? "-"}</b>
                    </div>
                  )}
                  <div className="flex flex-wrap gap-1.5">
                    {s.officer_member_ids.map((id) => (
                      <span key={id} className="px-2 py-0.5 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-xs font-medium">
                        {officerMap.get(id)?.name ?? "-"}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="card p-5 space-y-3">
          <h2 className="font-bold text-base flex items-center gap-2">
            <CalendarCheck2 className="w-4 h-4 text-[var(--accent)]" /> Absensi Petugas Hari Ini
          </h2>
          {todayOfficerIds.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)]">Belum ada petugas terjadwal hari ini.</p>
          ) : (
            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {todayOfficerIds.map((id) => {
                const status = attendance.get(id);
                return (
                  <div key={id} className="flex items-center justify-between gap-2 text-sm py-1.5 border-b border-[var(--border)]/50 last:border-0">
                    <span className="font-medium truncate">{officerMap.get(id)?.name ?? "-"}</span>
                    <div className="flex gap-1 shrink-0">
                      {(["hadir", "izin", "sakit", "alpa"] as const).map((st) => (
                        <button
                          key={st}
                          onClick={() => setStatus(id, st)}
                          className={`px-2 py-0.5 rounded-lg text-[11px] font-semibold capitalize cursor-pointer border ${
                            status === st
                              ? st === "hadir"
                                ? "bg-emerald-500 text-white border-emerald-500"
                                : st === "alpa"
                                  ? "bg-red-500 text-white border-red-500"
                                  : "bg-amber-500 text-white border-amber-500"
                              : "bg-[var(--surface-muted)] text-[var(--text-muted)] border-[var(--border)]"
                          }`}
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Violations Table */}
      <section className="card overflow-hidden">
        <div className="p-4 border-b border-[var(--border)] flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              className="input pl-9"
              placeholder="Cari nama siswa atau kelas..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select className="input w-auto" value={filterDuty} onChange={(e) => setFilterDuty(e.target.value)}>
            <option value="all">Semua Jenis Piket</option>
            {dutyTypes.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>
          <select className="input w-auto" value={filterGroup} onChange={(e) => setFilterGroup(e.target.value)}>
            <option value="all">Semua Kelas</option>
            {groups.map((g) => (
              <option key={g.id} value={g.name}>{g.name}</option>
            ))}
          </select>
          <button onClick={() => exportExcel(buildExportTable())} className="btn btn-ghost text-xs">
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" /> Excel
          </button>
          <button onClick={() => exportPdf(buildExportTable())} className="btn btn-ghost text-xs">
            <FileText className="w-4 h-4 text-rose-600" /> PDF
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase text-[var(--text-muted)] border-b border-[var(--border)] bg-[var(--surface-muted)]/50">
                <th className="p-3">#</th>
                <th className="p-3">Nama</th>
                <th className="p-3">Kelas</th>
                <th className="p-3 hidden md:table-cell">Jenis Piket</th>
                <th className="p-3">Pelanggaran</th>
                <th className="p-3 hidden lg:table-cell">Detail</th>
                <th className="p-3 hidden sm:table-cell">Waktu</th>
                {canEdit && <th className="p-3 text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody>
              {filtered.map((v, idx) => (
                <tr key={v.id} className="border-b border-[var(--border)]/50 hover:bg-[var(--surface-muted)]/30">
                  <td className="p-3 text-[var(--text-muted)]">{idx + 1}</td>
                  <td className="p-3 font-semibold">{v.member_name}</td>
                  <td className="p-3">{v.group_name ?? "-"}</td>
                  <td className="p-3 hidden md:table-cell text-xs text-[var(--text-muted)]">
                    {dtMap.get(v.duty_type_id)?.name ?? "-"}
                  </td>
                  <td className="p-3">
                    <div className="flex flex-wrap gap-1">
                      {v.violation_type_ids.map((id) => {
                        const vt = vtMap.get(id);
                        return (
                          <span key={id} className="px-2 py-0.5 rounded-lg bg-[var(--warn-soft)] text-[var(--warn)] text-xs font-semibold">
                            {vt?.code || vt?.label || "?"}
                          </span>
                        );
                      })}
                    </div>
                  </td>
                  <td className="p-3 hidden lg:table-cell text-xs text-[var(--text-muted)]">{v.note || "-"}</td>
                  <td className="p-3 hidden sm:table-cell font-mono text-xs">{formatTime(v.recorded_at, org.timezone)}</td>
                  {canEdit && (
                    <td className="p-3 text-right">
                      <button onClick={() => removeRow(v.id)} className="text-[var(--danger)] hover:opacity-70 cursor-pointer">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {filtered.length === 0 && (
            <div className="p-10 text-center text-sm text-[var(--text-muted)]">
              Belum ada pelanggaran tercatat hari ini.
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
