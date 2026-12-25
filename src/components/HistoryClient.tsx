"use client";

import { useEffect, useMemo, useState } from "react";
import { FileSpreadsheet, FileText, FileDown, Pencil, Trash2, Check, X } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { exportCsv, exportExcel, exportPdf } from "@/lib/exporters";
import { dayRangeISO, formatTime, monthRangeISO, partsInZone } from "@/lib/time";
import type { DutyType, Group, Organization, Role, Violation, ViolationType } from "@/lib/types";

export default function HistoryClient({
  org,
  role,
  dutyTypes,
  violationTypes,
  groups,
}: {
  org: Organization;
  role: Role;
  dutyTypes: DutyType[];
  violationTypes: ViolationType[];
  groups: Group[];
}) {
  const supabase = supabaseBrowser();
  const todayStr = partsInZone(new Date(), org.timezone).date;
  const [dutyId, setDutyId] = useState(dutyTypes[0]?.id ?? "");
  const [mode, setMode] = useState<"harian" | "bulanan">("harian");
  const [date, setDate] = useState(todayStr);
  const [month, setMonth] = useState(todayStr.slice(0, 7));
  const [groupFilter, setGroupFilter] = useState("all");
  const [rows, setRows] = useState<Violation[]>([]);
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState<Violation | null>(null);
  const [editNote, setEditNote] = useState("");
  const [editVTs, setEditVTs] = useState<string[]>([]);

  const canEdit = role === "admin" || role === "sekretaris";
  const vtMap = useMemo(() => new Map(violationTypes.map((v) => [v.id, v])), [violationTypes]);
  const dutyVTs = useMemo(() => violationTypes.filter((v) => v.duty_type_id === dutyId), [violationTypes, dutyId]);
  const currentDuty = dutyTypes.find((d) => d.id === dutyId);

  async function load() {
    if (!dutyId) return;
    setLoading(true);
    const range = mode === "harian" ? dayRangeISO(date, org.timezone) : monthRangeISO(month, org.timezone);
    const { data } = await supabase
      .from("violations")
      .select("*")
      .eq("org_id", org.id)
      .eq("duty_type_id", dutyId)
      .gte("recorded_at", range.from)
      .lte("recorded_at", range.to)
      .order("recorded_at", { ascending: false });
    setRows((data ?? []) as Violation[]);
    setLoading(false);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dutyId, mode, date, month]);

  const filtered = useMemo(
    () => rows.filter((r) => groupFilter === "all" || r.group_name === groupFilter),
    [rows, groupFilter],
  );

  // rekap bulanan per siswa
  const monthlyRecap = useMemo(() => {
    if (mode !== "bulanan") return [];
    const map = new Map<string, { name: string; group: string; total: number; points: number; counts: Record<string, number> }>();
    for (const r of filtered) {
      const key = `${r.member_name.toLowerCase()}|${r.group_name ?? ""}`;
      const cur = map.get(key) ?? { name: r.member_name, group: r.group_name ?? "-", total: 0, points: 0, counts: {} };
      cur.total++;
      for (const vid of r.violation_type_ids) {
        cur.counts[vid] = (cur.counts[vid] ?? 0) + 1;
        cur.points += vtMap.get(vid)?.points ?? 0;
      }
      map.set(key, cur);
    }
    return [...map.values()].sort((a, b) => b.total - a.total);
  }, [filtered, mode, vtMap]);

  function startEdit(v: Violation) {
    setEditing(v);
    setEditNote(v.note ?? "");
    setEditVTs(v.violation_type_ids);
  }

  async function saveEdit() {
    if (!editing || !editVTs.length) return;
    const { error } = await supabase
      .from("violations")
      .update({ note: editNote.trim() || null, violation_type_ids: editVTs })
      .eq("id", editing.id);
    if (!error) {
      setRows((prev) =>
        prev.map((x) => (x.id === editing.id ? { ...x, note: editNote.trim() || null, violation_type_ids: editVTs } : x)),
      );
      setEditing(null);
    }
  }

  async function deleteRow(id: string) {
    if (!confirm("Hapus catatan ini?")) return;
    const { error } = await supabase.from("violations").delete().eq("id", id);
    if (!error) setRows((prev) => prev.filter((x) => x.id !== id));
  }

  function buildExport() {
    const period = mode === "harian" ? date : month;
    if (mode === "bulanan") {
      return {
        title: `Rekap Bulanan ${currentDuty?.name ?? ""} — ${org.name}`,
        subtitle: `Periode: ${period}${groupFilter !== "all" ? ` · Kelas ${groupFilter}` : ""}`,
        columns: ["#", "Nama", "Kelas", ...dutyVTs.map((v) => v.code || v.label), "Total", "Poin"],
        rows: monthlyRecap.map((m, i) => [
          i + 1,
          m.name,
          m.group,
          ...dutyVTs.map((v) => m.counts[v.id] ?? 0),
          m.total,
          m.points,
        ]),
        fileName: `rekap-${period}`,
      };
    }
    return {
      title: `Riwayat ${currentDuty?.name ?? ""} — ${org.name}`,
      subtitle: `Tanggal: ${period}${groupFilter !== "all" ? ` · Kelas ${groupFilter}` : ""}`,
      columns: ["#", "Nama", "Kelas", "Pelanggaran", "Detail", "Waktu"],
      rows: filtered.map((r, i) => [
        i + 1,
        r.member_name,
        r.group_name ?? "-",
        r.violation_type_ids.map((id) => vtMap.get(id)?.code || vtMap.get(id)?.label || "?").join(", "),
        r.note ?? "-",
        formatTime(r.recorded_at, org.timezone),
      ]),
      fileName: `riwayat-${period}`,
    };
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">Riwayat &amp; Rekap</h1>
        <p className="text-sm text-[var(--text-muted)]">
          Filter harian/bulanan, export Excel/PDF/CSV{canEdit ? ", dan edit/hapus data." : "."}
        </p>
      </div>

      {/* Duty Type Tabs */}
      <div className="flex flex-wrap gap-2">
        {dutyTypes.map((d) => (
          <button
            key={d.id}
            onClick={() => setDutyId(d.id)}
            className={`btn text-sm ${dutyId === d.id ? "btn-primary" : "btn-ghost"}`}
          >
            {d.name}
          </button>
        ))}
      </div>

      {/* Controls */}
      <div className="card p-4 flex flex-wrap items-center gap-2">
        <select className="input w-auto" value={mode} onChange={(e) => setMode(e.target.value as "harian" | "bulanan")}>
          <option value="harian">Harian</option>
          <option value="bulanan">Bulanan</option>
        </select>
        {mode === "harian" ? (
          <input type="date" className="input w-auto" value={date} onChange={(e) => setDate(e.target.value)} />
        ) : (
          <input type="month" className="input w-auto" value={month} onChange={(e) => setMonth(e.target.value)} />
        )}
        <select className="input w-auto" value={groupFilter} onChange={(e) => setGroupFilter(e.target.value)}>
          <option value="all">Semua Kelas</option>
          {groups.map((g) => (
            <option key={g.id} value={g.name}>{g.name}</option>
          ))}
        </select>
        <div className="flex gap-2 ml-auto">
          <button onClick={() => exportExcel(buildExport())} className="btn btn-ghost text-xs">
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" /> Excel
          </button>
          <button onClick={() => exportPdf(buildExport())} className="btn btn-ghost text-xs">
            <FileText className="w-4 h-4 text-rose-600" /> PDF
          </button>
          <button onClick={() => exportCsv(buildExport())} className="btn btn-ghost text-xs">
            <FileDown className="w-4 h-4" /> CSV
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="card overflow-x-auto">
        {mode === "harian" ? (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase text-[var(--text-muted)] border-b border-[var(--border)] bg-[var(--surface-muted)]/50">
                <th className="p-3">#</th>
                <th className="p-3">Nama</th>
                <th className="p-3">Kelas</th>
                <th className="p-3">Pelanggaran</th>
                <th className="p-3">Detail</th>
                <th className="p-3">Waktu</th>
                {canEdit && <th className="p-3 text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody>
              {filtered.map((r, i) => (
                <tr key={r.id} className="border-b border-[var(--border)]/50">
                  <td className="p-3 text-[var(--text-muted)]">{i + 1}</td>
                  <td className="p-3 font-semibold">{r.member_name}</td>
                  <td className="p-3">{r.group_name ?? "-"}</td>
                  <td className="p-3">
                    {editing?.id === r.id ? (
                      <div className="flex flex-wrap gap-1">
                        {dutyVTs.map((vt) => (
                          <button
                            type="button"
                            key={vt.id}
                            onClick={() =>
                              setEditVTs((prev) =>
                                prev.includes(vt.id) ? prev.filter((x) => x !== vt.id) : [...prev, vt.id],
                              )
                            }
                            className={`px-2 py-0.5 rounded text-xs font-semibold border cursor-pointer ${
                              editVTs.includes(vt.id)
                                ? "bg-[var(--accent)] text-white border-[var(--accent)]"
                                : "bg-[var(--surface-muted)] border-[var(--border)]"
                            }`}
                          >
                            {vt.code || vt.label}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-1">
                        {r.violation_type_ids.map((id) => (
                          <span key={id} className="px-2 py-0.5 rounded-lg bg-[var(--warn-soft)] text-[var(--warn)] text-xs font-semibold">
                            {vtMap.get(id)?.code || vtMap.get(id)?.label || "?"}
                          </span>
                        ))}
                      </div>
                    )}
                  </td>
                  <td className="p-3 text-xs text-[var(--text-muted)]">
                    {editing?.id === r.id ? (
                      <input className="input py-1 px-2 text-xs" value={editNote} onChange={(e) => setEditNote(e.target.value)} />
                    ) : (
                      r.note || "-"
                    )}
                  </td>
                  <td className="p-3 font-mono text-xs">{formatTime(r.recorded_at, org.timezone)}</td>
                  {canEdit && (
                    <td className="p-3 text-right space-x-1 whitespace-nowrap">
                      {editing?.id === r.id ? (
                        <>
                          <button onClick={saveEdit} className="btn btn-primary py-1 px-2 text-xs"><Check className="w-3.5 h-3.5" /></button>
                          <button onClick={() => setEditing(null)} className="btn btn-ghost py-1 px-2 text-xs"><X className="w-3.5 h-3.5" /></button>
                        </>
                      ) : (
                        <>
                          <button onClick={() => startEdit(r)} className="btn btn-ghost py-1 px-2 text-xs"><Pencil className="w-3.5 h-3.5" /></button>
                          <button onClick={() => deleteRow(r.id)} className="btn btn-danger py-1 px-2 text-xs"><Trash2 className="w-3.5 h-3.5" /></button>
                        </>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase text-[var(--text-muted)] border-b border-[var(--border)] bg-[var(--surface-muted)]/50">
                <th className="p-3">#</th>
                <th className="p-3">Nama</th>
                <th className="p-3">Kelas</th>
                {dutyVTs.map((v) => (
                  <th key={v.id} className="p-3 text-center">{v.code || v.label}</th>
                ))}
                <th className="p-3 text-center">Total</th>
                <th className="p-3 text-center">Poin</th>
              </tr>
            </thead>
            <tbody>
              {monthlyRecap.map((m, i) => (
                <tr key={`${m.name}-${m.group}`} className="border-b border-[var(--border)]/50">
                  <td className="p-3 text-[var(--text-muted)]">{i + 1}</td>
                  <td className="p-3 font-semibold">{m.name}</td>
                  <td className="p-3">{m.group}</td>
                  {dutyVTs.map((v) => (
                    <td key={v.id} className="p-3 text-center">{m.counts[v.id] ?? 0}</td>
                  ))}
                  <td className="p-3 text-center font-bold">{m.total}</td>
                  <td className="p-3 text-center font-bold text-[var(--accent)]">{m.points}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {!loading && filtered.length === 0 && (
          <div className="p-8 text-center text-sm text-[var(--text-muted)]">Tidak ada data pada periode ini.</div>
        )}
        {loading && (
          <div className="p-8 text-center text-sm text-[var(--text-muted)]">Memuat data...</div>
        )}
      </div>
    </div>
  );
}
