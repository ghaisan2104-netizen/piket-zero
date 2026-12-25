"use client";

import { useMemo, useState } from "react";
import { Shuffle, RotateCcw, Save, Camera, Trash2, CheckCircle2 } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { generateFairSchedule } from "@/lib/scheduler";
import { bestMatches } from "@/lib/names";
import { parseScheduleImageAction } from "@/app/actions/ocr";
import { WEEKDAYS, type DutyType, type Group, type Member, type Organization, type Schedule } from "@/lib/types";

type DraftKey = string; // `${weekday}:${dutyTypeId}`
interface DraftCell {
  picId: string | null;
  officerIds: string[];
}

export default function ScheduleClient({
  org,
  dutyTypes,
  officers,
  groups,
  initialSchedules,
}: {
  org: Organization;
  dutyTypes: DutyType[];
  officers: Member[];
  groups: Group[];
  initialSchedules: Schedule[];
}) {
  const supabase = supabaseBrowser();
  const groupMap = useMemo(() => new Map(groups.map((g) => [g.id, g])), [groups]);
  const [draft, setDraft] = useState<Map<DraftKey, DraftCell>>(() => {
    const m = new Map<DraftKey, DraftCell>();
    for (const s of initialSchedules) {
      m.set(`${s.weekday}:${s.duty_type_id}`, {
        picId: s.pic_member_id,
        officerIds: [...s.officer_member_ids],
      });
    }
    return m;
  });
  const [excludeLevels, setExcludeLevels] = useState<string>("XII");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const days = org.active_weekdays.length ? org.active_weekdays : [1, 2, 3, 4, 5];

  const picCandidates = useMemo(
    () =>
      officers.filter((o) => {
        if (!org.pic_level) return true;
        return groupMap.get(o.group_id ?? "")?.level === org.pic_level;
      }),
    [officers, org.pic_level, groupMap],
  );

  function getCell(weekday: number, dtId: string): DraftCell {
    return draft.get(`${weekday}:${dtId}`) ?? { picId: null, officerIds: [] };
  }

  function setCell(weekday: number, dtId: string, cell: DraftCell) {
    setDraft((prev) => new Map(prev).set(`${weekday}:${dtId}`, cell));
  }

  function doRandomize() {
    if (!officers.length || !dutyTypes.length) {
      setErr("Pastikan sudah ada petugas piket (di menu Anggota) dan jenis piket (di Pengaturan).");
      return;
    }
    const exclude = excludeLevels
      .split(",")
      .map((x) => x.trim().toUpperCase())
      .filter(Boolean);

    const assignments = generateFairSchedule(
      officers.map((o) => ({
        id: o.id,
        gender: o.gender,
        level: groupMap.get(o.group_id ?? "")?.level ?? null,
        dutyCount: o.duty_count,
      })),
      days.flatMap((weekday) =>
        dutyTypes.map((dt) => ({ weekday, dutyTypeId: dt.id, officers: dt.officers_per_day })),
      ),
      { picLevel: org.pic_level, excludeLevels: exclude },
    );

    const next = new Map<DraftKey, DraftCell>();
    for (const a of assignments) {
      next.set(`${a.weekday}:${a.dutyTypeId}`, { picId: a.picId, officerIds: a.officerIds });
    }
    setDraft(next);
    setErr(null);
    setMsg("Draft jadwal acak adil siap. Periksa lalu klik Simpan Semua Jadwal.");
  }

  async function doOcr(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    setErr(null);
    setMsg(null);
    const fd = new FormData();
    fd.set("image", file);
    fd.set("dutyNames", dutyTypes.map((d) => d.name).join(", "));
    const res = await parseScheduleImageAction(fd);
    setBusy(false);
    if (!res.ok || !res.days) {
      setErr(res.error ?? "Gagal membaca gambar jadwal.");
      return;
    }

    const next = new Map(draft);
    for (const d of res.days) {
      const picMatch = d.picName ? bestMatches(d.picName, officers, (o) => o.name, 1)[0] : undefined;
      const picId = picMatch && picMatch.score >= 0.72 ? picMatch.item.id : null;
      for (const group of d.officers) {
        const dtMatch = group.dutyTypeName
          ? bestMatches(group.dutyTypeName, dutyTypes, (x) => x.name, 1)[0]?.item
          : dutyTypes[0];
        if (!dtMatch) continue;
        const ids = group.names
          .map((n) => bestMatches(n, officers, (o) => o.name, 1)[0])
          .filter((m) => m && m.score >= 0.72)
          .map((m) => m!.item.id);
        next.set(`${d.weekday}:${dtMatch.id}`, { picId, officerIds: ids });
      }
    }
    setDraft(next);
    setMsg("Jadwal berhasil dibaca dari gambar (draft). Periksa sebelum menyimpan.");
  }

  async function saveAll() {
    setBusy(true);
    setErr(null);
    setMsg(null);
    const rows = days.flatMap((weekday) =>
      dutyTypes.map((dt) => {
        const c = getCell(weekday, dt.id);
        return {
          org_id: org.id,
          weekday,
          duty_type_id: dt.id,
          pic_member_id: c.picId || null,
          officer_member_ids: c.officerIds.filter(Boolean),
          updated_at: new Date().toISOString(),
        };
      }),
    );

    const { error } = await supabase.from("schedules").upsert(rows, { onConflict: "org_id,weekday,duty_type_id" });
    if (error) {
      setBusy(false);
      return setErr(error.message);
    }

    const usedIds = rows.flatMap((r) => [...(r.pic_member_id ? [r.pic_member_id] : []), ...r.officer_member_ids]);
    if (usedIds.length) {
      await supabase.rpc("bump_duty_counts", { member_ids: [...new Set(usedIds)] });
    }
    setBusy(false);
    setMsg("Semua jadwal berhasil disimpan dan disinkronkan ke Dashboard.");
  }

  async function clearAll() {
    if (!confirm("Hapus semua jadwal piket?")) return;
    await supabase.from("schedules").delete().eq("org_id", org.id);
    setDraft(new Map());
    setMsg("Semua jadwal dikosongkan.");
  }

  async function resetRound() {
    if (!confirm("Reset hitungan piket semua anggota ke 0 (putaran baru)?")) return;
    const { error } = await supabase.rpc("reset_duty_round");
    if (error) return setErr(error.message);
    setMsg("Putaran jadwal di-reset. Semua petugas dimulai dari 0.");
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Kelola Jadwal Piket</h1>
          <p className="text-sm text-[var(--text-muted)]">
            {officers.length} calon petugas · PJ dari level <b>{org.pic_level || "bebas"}</b>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={saveAll} disabled={busy} className="btn btn-primary">
            <Save className="w-4 h-4" /> Simpan Semua Jadwal
          </button>
          <button onClick={clearAll} disabled={busy} className="btn btn-danger">
            <Trash2 className="w-4 h-4" /> Hapus Semua
          </button>
        </div>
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

      {/* Randomizer & OCR Tools */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="card p-5 space-y-3">
          <h2 className="font-bold text-base flex items-center gap-2">
            <Shuffle className="w-4 h-4 text-[var(--accent)]" /> Acak Jadwal Otomatis (Adil)
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            Mendahulukan petugas yang paling jarang piket dan menyeimbangkan putra/putri. Hasil masuk sebagai draft.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <input
              className="input text-xs w-44"
              placeholder="Kecualikan level (mis. XII)"
              value={excludeLevels}
              onChange={(e) => setExcludeLevels(e.target.value)}
            />
            <button onClick={doRandomize} className="btn btn-primary text-xs">
              <Shuffle className="w-4 h-4" /> Acak Jadwal
            </button>
            <button onClick={resetRound} className="btn btn-ghost text-xs">
              <RotateCcw className="w-4 h-4" /> Reset Putaran
            </button>
          </div>
        </section>

        <section className="card p-5 space-y-3">
          <h2 className="font-bold text-base flex items-center gap-2">
            <Camera className="w-4 h-4 text-[var(--accent)]" /> Import dari Foto (AI OCR)
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            Unggah foto jadwal piket. Gemini AI akan membaca nama &amp; mencocokkannya ke daftar petugas sebagai draft.
          </p>
          <label className="btn btn-ghost text-xs cursor-pointer">
            <Camera className="w-4 h-4" /> {busy ? "Membaca gambar..." : "Pilih Foto Jadwal"}
            <input type="file" accept="image/*" className="hidden" onChange={doOcr} disabled={busy} />
          </label>
        </section>
      </div>

      {/* Day Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {days.map((weekday) => (
          <section key={weekday} className="card p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--border)] pb-2">
              <h3 className="font-extrabold text-base">{WEEKDAYS[weekday]}</h3>
              <button
                type="button"
                onClick={() => dutyTypes.forEach((dt) => setCell(weekday, dt.id, { picId: null, officerIds: [] }))}
                className="text-xs text-[var(--danger)] font-semibold hover:underline cursor-pointer"
              >
                Kosongkan
              </button>
            </div>

            {dutyTypes.map((dt) => {
              const cell = getCell(weekday, dt.id);
              const slots = Array.from({ length: dt.officers_per_day }, (_, i) => cell.officerIds[i] ?? "");
              return (
                <div key={dt.id} className="space-y-2 p-3 rounded-xl bg-[var(--surface-muted)]/60 border border-[var(--border)]">
                  <div className="text-xs font-bold uppercase text-[var(--accent-text)]">{dt.name}</div>

                  <div>
                    <label className="text-[11px] font-semibold text-[var(--text-muted)] block mb-1">
                      Penanggung Jawab ({org.pic_level || "Bebas"})
                    </label>
                    <select
                      className="input py-1.5 text-xs"
                      value={cell.picId ?? ""}
                      onChange={(e) => setCell(weekday, dt.id, { ...cell, picId: e.target.value || null })}
                    >
                      <option value="">-- Pilih PJ --</option>
                      {picCandidates.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.name} ({groupMap.get(o.group_id ?? "")?.name ?? "-"})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {slots.map((val, i) => (
                      <select
                        key={i}
                        className="input py-1.5 text-xs"
                        value={val}
                        onChange={(e) => {
                          const next = [...slots];
                          next[i] = e.target.value;
                          setCell(weekday, dt.id, { ...cell, officerIds: next.filter(Boolean) });
                        }}
                      >
                        <option value="">Petugas {i + 1}...</option>
                        {officers.map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.name} ({o.gender ?? "?"} · {o.duty_count}x)
                          </option>
                        ))}
                      </select>
                    ))}
                  </div>
                </div>
              );
            })}
          </section>
        ))}
      </div>
    </div>
  );
}
