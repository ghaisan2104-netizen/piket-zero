"use client";

import { useMemo, useState } from "react";
import { CheckCircle2, Clock, CloudOff, Send, ArrowLeft } from "lucide-react";
import { saveViolation } from "@/lib/offline-queue";
import { normalizeName } from "@/lib/names";
import { formatTime, windowState } from "@/lib/time";
import type { DutyType, Group, Member, Organization, Role, Violation, ViolationType } from "@/lib/types";

export default function InputClient({
  org,
  role,
  dutyTypes,
  violationTypes,
  groups,
  members,
  initialToday,
}: {
  org: Organization;
  role: Role;
  dutyTypes: DutyType[];
  violationTypes: ViolationType[];
  groups: Group[];
  members: Member[];
  initialToday: Violation[];
}) {
  const [selectedDuty, setSelectedDuty] = useState<DutyType | null>(null);
  const [memberName, setMemberName] = useState("");
  const [memberId, setMemberId] = useState<string | null>(null);
  const [groupName, setGroupName] = useState("");
  const [selectedVTs, setSelectedVTs] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "offline" | "err"; text: string } | null>(null);
  const [recent, setRecent] = useState(initialToday);
  const [showSuggest, setShowSuggest] = useState(false);

  const groupMap = useMemo(() => new Map(groups.map((g) => [g.id, g.name])), [groups]);
  const vtMap = useMemo(() => new Map(violationTypes.map((v) => [v.id, v])), [violationTypes]);

  const suggestions = useMemo(() => {
    const q = normalizeName(memberName);
    if (q.length < 2) return [];
    return members.filter((m) => m.name_normalized.includes(q)).slice(0, 8);
  }, [memberName, members]);

  const dutyVTs = useMemo(
    () => (selectedDuty ? violationTypes.filter((v) => v.duty_type_id === selectedDuty.id) : []),
    [selectedDuty, violationTypes],
  );

  const win = selectedDuty
    ? windowState(selectedDuty.open_time, selectedDuty.close_time, new Date(), org.timezone)
    : null;
  const blockedByWindow = Boolean(win && !win.open && role !== "admin");

  function toggleVT(id: string) {
    if (!selectedDuty) return;
    if (selectedDuty.multi_select) {
      setSelectedVTs((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
    } else {
      setSelectedVTs([id]);
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedDuty || !memberName.trim() || !selectedVTs.length) {
      setMsg({ kind: "err", text: "Nama dan minimal satu jenis pelanggaran wajib diisi." });
      return;
    }
    setBusy(true);
    setMsg(null);
    const client_id = crypto.randomUUID();
    const recorded_at = new Date().toISOString();
    try {
      const result = await saveViolation({
        client_id,
        org_id: org.id,
        duty_type_id: selectedDuty.id,
        member_id: memberId,
        member_name: memberName.trim(),
        group_name: groupName || null,
        violation_type_ids: selectedVTs,
        note: note.trim() || null,
        recorded_at,
      });

      setRecent((prev) => [
        {
          id: client_id,
          org_id: org.id,
          duty_type_id: selectedDuty.id,
          member_id: memberId,
          member_name: memberName.trim(),
          group_name: groupName || null,
          violation_type_ids: selectedVTs,
          note: note.trim() || null,
          recorded_by: null,
          recorded_at,
          client_id,
        },
        ...prev,
      ]);

      setMsg(
        result === "sent"
          ? { kind: "ok", text: `Tersimpan: ${memberName.trim()}` }
          : { kind: "offline", text: "Sedang offline — disimpan di antrean, otomatis terkirim saat online." },
      );
      setMemberName("");
      setMemberId(null);
      setSelectedVTs([]);
      setNote("");
    } catch (ex) {
      setMsg({ kind: "err", text: ex instanceof Error ? ex.message : "Gagal menyimpan data." });
    } finally {
      setBusy(false);
    }
  }

  if (!selectedDuty) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Input Pelanggaran</h1>
          <p className="text-sm text-[var(--text-muted)]">Pilih jenis piket terlebih dahulu.</p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {dutyTypes.map((dt) => {
            const st = windowState(dt.open_time, dt.close_time, new Date(), org.timezone);
            const h = Math.floor(st.minutesUntilOpen / 60);
            const m = st.minutesUntilOpen % 60;
            return (
              <button
                key={dt.id}
                onClick={() => {
                  setSelectedDuty(dt);
                  setSelectedVTs([]);
                  setMsg(null);
                }}
                className="card p-5 text-left hover:border-[var(--accent)] transition-colors cursor-pointer space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="font-bold text-lg">{dt.name}</div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                      st.open || role === "admin"
                        ? "bg-[var(--accent-soft)] text-[var(--accent-text)]"
                        : "bg-[var(--warn-soft)] text-[var(--warn)]"
                    }`}
                  >
                    {st.alwaysOpen ? "24 Jam" : st.open ? "Buka" : `Buka ${h}j ${m}m`}
                  </span>
                </div>
                <p className="text-sm text-[var(--text-muted)]">
                  {dt.description || (dt.open_time && dt.close_time ? `Jam input ${dt.open_time.slice(0, 5)}–${dt.close_time.slice(0, 5)}` : "Input bebas 24 jam")}
                </p>
              </button>
            );
          })}
          {dutyTypes.length === 0 && (
            <p className="text-sm text-[var(--text-muted)]">Belum ada jenis piket. Minta Admin menambahkannya di menu Pengaturan.</p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="flex items-center gap-3">
        <button onClick={() => setSelectedDuty(null)} className="btn btn-ghost py-2 px-3 text-xs">
          <ArrowLeft className="w-4 h-4" /> Ganti Jenis
        </button>
        <div>
          <h1 className="text-xl font-extrabold">{selectedDuty.name}</h1>
          <p className="text-xs text-[var(--text-muted)]">
            {win?.alwaysOpen
              ? "Input dibuka 24 jam"
              : `Jam input ${selectedDuty.open_time?.slice(0, 5)} – ${selectedDuty.close_time?.slice(0, 5)}`}
          </p>
        </div>
      </div>

      {blockedByWindow && (
        <div className="rounded-xl bg-[var(--warn-soft)] text-[var(--warn)] px-4 py-3 text-sm font-semibold flex items-center gap-2">
          <Clock className="w-4 h-4 shrink-0" />
          Input sedang ditutup. Buka kembali dalam {Math.floor(win!.minutesUntilOpen / 60)} jam {win!.minutesUntilOpen % 60} menit.
        </div>
      )}

      {msg && (
        <div
          className={`rounded-xl px-4 py-3 text-sm font-semibold flex items-center gap-2 ${
            msg.kind === "ok"
              ? "bg-[var(--accent-soft)] text-[var(--accent-text)]"
              : msg.kind === "offline"
                ? "bg-[var(--warn-soft)] text-[var(--warn)]"
                : "bg-[var(--danger-soft)] text-[var(--danger)]"
          }`}
        >
          {msg.kind === "offline" ? <CloudOff className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
          {msg.text}
        </div>
      )}

      <form onSubmit={onSubmit} className="card p-5 space-y-4">
        <div className="relative">
          <label className="block text-xs font-semibold uppercase text-[var(--text-muted)] mb-1.5">
            Nama Siswa / Anggota *
          </label>
          <input
            className="input"
            placeholder="Ketik nama untuk mencari..."
            value={memberName}
            onFocus={() => setShowSuggest(true)}
            onBlur={() => setTimeout(() => setShowSuggest(false), 180)}
            onChange={(e) => {
              setMemberName(e.target.value);
              setMemberId(null);
              setShowSuggest(true);
            }}
            required
          />
          {showSuggest && suggestions.length > 0 && (
            <div className="absolute z-20 mt-1 w-full card shadow-lg max-h-56 overflow-y-auto py-1">
              {suggestions.map((m) => (
                <button
                  type="button"
                  key={m.id}
                  onMouseDown={() => {
                    setMemberName(m.name);
                    setMemberId(m.id);
                    setGroupName(groupMap.get(m.group_id ?? "") ?? "");
                    setShowSuggest(false);
                  }}
                  className="w-full text-left px-3.5 py-2 text-sm hover:bg-[var(--surface-muted)] flex justify-between cursor-pointer"
                >
                  <span className="font-medium">{m.name}</span>
                  <span className="text-xs text-[var(--text-muted)]">{groupMap.get(m.group_id ?? "") ?? "-"}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div>
          <label className="block text-xs font-semibold uppercase text-[var(--text-muted)] mb-1.5">
            Kelas / Kelompok
          </label>
          <select className="input" value={groupName} onChange={(e) => setGroupName(e.target.value)}>
            <option value="">Pilih kelas...</option>
            {groups.map((g) => (
              <option key={g.id} value={g.name}>{g.name}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold uppercase text-[var(--text-muted)] mb-2">
            Jenis Pelanggaran * {selectedDuty.multi_select ? "(bisa pilih lebih dari 1)" : "(pilih 1)"}
          </label>
          <div className="flex flex-wrap gap-2">
            {dutyVTs.map((vt) => {
              const active = selectedVTs.includes(vt.id);
              return (
                <button
                  type="button"
                  key={vt.id}
                  onClick={() => toggleVT(vt.id)}
                  className={`px-3.5 py-2 rounded-xl text-sm font-semibold border cursor-pointer transition-colors ${
                    active
                      ? "bg-[var(--accent)] text-white border-[var(--accent)]"
                      : "bg-[var(--surface-muted)] text-[var(--text)] border-[var(--border)]"
                  }`}
                >
                  {vt.code ? `${vt.code} · ` : ""}
                  {vt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold uppercase text-[var(--text-muted)] mb-1.5">
            Keterangan Tambahan (opsional)
          </label>
          <textarea
            className="input min-h-[76px]"
            placeholder="Catatan singkat jika diperlukan..."
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>

        <button type="submit" disabled={busy || blockedByWindow} className="btn btn-primary w-full py-3">
          <Send className="w-4 h-4" />
          {busy ? "Menyimpan..." : "Simpan Data Pelanggaran"}
        </button>
      </form>

      {/* Recent entries today */}
      <section className="card p-4 space-y-2">
        <h2 className="font-bold text-sm">Entri Terbaru Hari Ini</h2>
        {recent.filter((r) => r.duty_type_id === selectedDuty.id).slice(0, 8).map((r) => (
          <div key={r.id} className="flex items-center justify-between text-sm py-2 border-b border-[var(--border)]/50 last:border-0">
            <div>
              <div className="font-semibold">{r.member_name} <span className="text-xs font-normal text-[var(--text-muted)]">({r.group_name ?? "-"})</span></div>
              <div className="text-xs text-[var(--text-muted)]">
                {r.violation_type_ids.map((id) => vtMap.get(id)?.code || vtMap.get(id)?.label || "?").join(", ")}
              </div>
            </div>
            <span className="font-mono text-xs text-[var(--text-muted)]">{formatTime(r.recorded_at, org.timezone)}</span>
          </div>
        ))}
        {recent.filter((r) => r.duty_type_id === selectedDuty.id).length === 0 && (
          <p className="text-xs text-[var(--text-muted)]">Belum ada entri untuk jenis piket ini hari ini.</p>
        )}
      </section>
    </div>
  );
}
