"use client";

import { useState } from "react";
import { Plus, Save, Trash2, CheckCircle2 } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { WEEKDAYS, type DutyType, type Group, type Organization, type ViolationType } from "@/lib/types";
import { levelFromGroup } from "@/lib/importers";

const PRESET_COLORS = ["#0D9488", "#0284C7", "#4F46E5", "#16A34A", "#D97706", "#E11D48"];

export default function SettingsClient({
  org: initialOrg,
  groups: initialGroups,
  dutyTypes: initialDutyTypes,
  violationTypes: initialViolationTypes,
}: {
  org: Organization;
  groups: Group[];
  dutyTypes: DutyType[];
  violationTypes: ViolationType[];
}) {
  const supabase = supabaseBrowser();
  const [org, setOrg] = useState(initialOrg);
  const [groups, setGroups] = useState(initialGroups);
  const [dutyTypes, setDutyTypes] = useState(initialDutyTypes);
  const [violationTypes, setViolationTypes] = useState(initialViolationTypes);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const [newGroup, setNewGroup] = useState("");
  const [newDuty, setNewDuty] = useState({ name: "", desc: "", open: "", close: "", multi: true, officers: 4 });
  const [newVT, setNewVT] = useState({ dutyId: initialDutyTypes[0]?.id ?? "", code: "", label: "", points: 3 });

  const flash = (ok: string) => {
    setErr(null);
    setMsg(ok);
    setTimeout(() => setMsg(null), 3000);
  };

  async function saveOrg() {
    const { error } = await supabase
      .from("organizations")
      .update({
        name: org.name,
        logo_url: org.logo_url || null,
        accent_color: org.accent_color,
        active_weekdays: org.active_weekdays,
        pic_level: org.pic_level || null,
      })
      .eq("id", org.id);
    if (error) return setErr(error.message);
    flash("Pengaturan organisasi tersimpan.");
  }

  function toggleWeekday(d: number) {
    setOrg((prev) => ({
      ...prev,
      active_weekdays: prev.active_weekdays.includes(d)
        ? prev.active_weekdays.filter((x) => x !== d)
        : [...prev.active_weekdays, d].sort((a, b) => a - b),
    }));
  }

  async function addGroup() {
    const name = newGroup.trim();
    if (!name) return;
    const { data, error } = await supabase
      .from("groups")
      .insert({ org_id: org.id, name, level: levelFromGroup(name), sort: groups.length + 1 })
      .select()
      .single();
    if (error) return setErr(error.message);
    setGroups((g) => [...g, data as Group]);
    setNewGroup("");
    flash(`Kelompok "${name}" ditambahkan.`);
  }

  async function deleteGroup(id: string) {
    const { error } = await supabase.from("groups").delete().eq("id", id);
    if (error) return setErr(error.message);
    setGroups((g) => g.filter((x) => x.id !== id));
  }

  async function addDutyType() {
    if (!newDuty.name.trim()) return;
    const { data, error } = await supabase
      .from("duty_types")
      .insert({
        org_id: org.id,
        name: newDuty.name.trim(),
        description: newDuty.desc.trim() || null,
        open_time: newDuty.open || null,
        close_time: newDuty.close || null,
        multi_select: newDuty.multi,
        officers_per_day: Number(newDuty.officers) || 4,
        sort: dutyTypes.length + 1,
      })
      .select()
      .single();
    if (error) return setErr(error.message);
    const dt = data as DutyType;
    setDutyTypes((d) => [...d, dt]);
    if (!newVT.dutyId) setNewVT((v) => ({ ...v, dutyId: dt.id }));
    setNewDuty({ name: "", desc: "", open: "", close: "", multi: true, officers: 4 });
    flash(`Jenis piket "${dt.name}" ditambahkan.`);
  }

  async function deleteDutyType(id: string) {
    if (!confirm("Hapus jenis piket ini beserta kategori pelanggarannya?")) return;
    const { error } = await supabase.from("duty_types").delete().eq("id", id);
    if (error) return setErr(error.message);
    setDutyTypes((d) => d.filter((x) => x.id !== id));
    setViolationTypes((v) => v.filter((x) => x.duty_type_id !== id));
  }

  async function addViolationType() {
    if (!newVT.dutyId || !newVT.label.trim()) return;
    const { data, error } = await supabase
      .from("violation_types")
      .insert({
        org_id: org.id,
        duty_type_id: newVT.dutyId,
        code: newVT.code.trim().toUpperCase() || null,
        label: newVT.label.trim(),
        points: Number(newVT.points) || 0,
        sort: violationTypes.length + 1,
      })
      .select()
      .single();
    if (error) return setErr(error.message);
    setViolationTypes((v) => [...v, data as ViolationType]);
    setNewVT((v) => ({ ...v, code: "", label: "", points: 3 }));
    flash("Kategori pelanggaran ditambahkan.");
  }

  async function deleteViolationType(id: string) {
    const { error } = await supabase.from("violation_types").delete().eq("id", id);
    if (error) return setErr(error.message);
    setViolationTypes((v) => v.filter((x) => x.id !== id));
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">Pengaturan Organisasi</h1>
        <p className="text-sm text-[var(--text-muted)]">
          Sesuaikan identitas, hari piket, kelas/kelompok, jenis piket, dan kategori pelanggaran.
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

      {/* Identitas Organisasi */}
      <section className="card p-5 space-y-4">
        <h2 className="font-bold text-base">Identitas &amp; Jadwal Umum</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="text-xs font-semibold text-[var(--text-muted)] block mb-1">Nama Organisasi</label>
            <input className="input" value={org.name} onChange={(e) => setOrg({ ...org, name: e.target.value })} />
          </div>
          <div>
            <label className="text-xs font-semibold text-[var(--text-muted)] block mb-1">Kode Login (Slug)</label>
            <input className="input opacity-70" value={org.slug} disabled />
          </div>
          <div>
            <label className="text-xs font-semibold text-[var(--text-muted)] block mb-1">URL Logo (opsional)</label>
            <input
              className="input"
              placeholder="https://..."
              value={org.logo_url ?? ""}
              onChange={(e) => setOrg({ ...org, logo_url: e.target.value })}
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-[var(--text-muted)] block mb-1">Level Penanggung Jawab (PJ)</label>
            <input
              className="input"
              placeholder="mis. XI"
              value={org.pic_level ?? ""}
              onChange={(e) => setOrg({ ...org, pic_level: e.target.value })}
            />
          </div>
        </div>

        <div>
          <label className="text-xs font-semibold text-[var(--text-muted)] block mb-2">Warna Aksen</label>
          <div className="flex flex-wrap items-center gap-2">
            {PRESET_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setOrg({ ...org, accent_color: c })}
                className={`w-8 h-8 rounded-full border-2 cursor-pointer ${
                  org.accent_color.toUpperCase() === c ? "border-[var(--text)] scale-110" : "border-transparent"
                }`}
                style={{ backgroundColor: c }}
                title={c}
              />
            ))}
            <input
              type="color"
              value={org.accent_color}
              onChange={(e) => setOrg({ ...org, accent_color: e.target.value })}
              className="w-9 h-8 rounded cursor-pointer border border-[var(--border)]"
            />
          </div>
        </div>

        <div>
          <label className="text-xs font-semibold text-[var(--text-muted)] block mb-2">Hari Aktif Piket</label>
          <div className="flex flex-wrap gap-2">
            {[1, 2, 3, 4, 5, 6, 7].map((d) => {
              const active = org.active_weekdays.includes(d);
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => toggleWeekday(d)}
                  className={`px-3 py-1.5 rounded-xl text-sm font-semibold border cursor-pointer ${
                    active
                      ? "bg-[var(--accent)] text-white border-[var(--accent)]"
                      : "bg-[var(--surface-muted)] text-[var(--text-muted)] border-[var(--border)]"
                  }`}
                >
                  {WEEKDAYS[d]}
                </button>
              );
            })}
          </div>
        </div>

        <button onClick={saveOrg} className="btn btn-primary">
          <Save className="w-4 h-4" /> Simpan Identitas
        </button>
      </section>

      {/* Kelompok / Kelas */}
      <section className="card p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-base">Daftar Kelas / Kelompok ({groups.length})</h2>
        </div>
        <div className="flex gap-2">
          <input
            className="input max-w-xs"
            placeholder="mis. X TKJ 1 atau Divisi A"
            value={newGroup}
            onChange={(e) => setNewGroup(e.target.value)}
          />
          <button onClick={addGroup} className="btn btn-primary">
            <Plus className="w-4 h-4" /> Tambah
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          {groups.map((g) => (
            <span
              key={g.id}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--surface-muted)] border border-[var(--border)] text-sm"
            >
              <span className="font-medium">{g.name}</span>
              <button onClick={() => deleteGroup(g.id)} className="text-[var(--text-muted)] hover:text-[var(--danger)] cursor-pointer">
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </span>
          ))}
          {groups.length === 0 && (
            <p className="text-sm text-[var(--text-muted)]">Belum ada kelas. Bisa ditambah manual atau otomatis saat Import Anggota.</p>
          )}
        </div>
      </section>

      {/* Jenis Piket */}
      <section className="card p-5 space-y-4">
        <h2 className="font-bold text-base">Jenis Piket &amp; Jam Input</h2>
        <div className="grid grid-cols-1 md:grid-cols-6 gap-2">
          <input
            className="input md:col-span-2"
            placeholder="Nama jenis piket (mis. Piket Gerbang)"
            value={newDuty.name}
            onChange={(e) => setNewDuty({ ...newDuty, name: e.target.value })}
          />
          <input
            className="input"
            type="time"
            title="Jam buka (kosong = 24 jam)"
            value={newDuty.open}
            onChange={(e) => setNewDuty({ ...newDuty, open: e.target.value })}
          />
          <input
            className="input"
            type="time"
            title="Jam tutup (kosong = 24 jam)"
            value={newDuty.close}
            onChange={(e) => setNewDuty({ ...newDuty, close: e.target.value })}
          />
          <input
            className="input"
            type="number"
            min={1}
            max={20}
            title="Petugas per hari"
            value={newDuty.officers}
            onChange={(e) => setNewDuty({ ...newDuty, officers: Number(e.target.value) })}
          />
          <button onClick={addDutyType} className="btn btn-primary">
            <Plus className="w-4 h-4" /> Tambah
          </button>
        </div>

        <div className="space-y-2">
          {dutyTypes.map((dt) => (
            <div key={dt.id} className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/50">
              <div>
                <div className="font-semibold text-sm">{dt.name}</div>
                <div className="text-xs text-[var(--text-muted)]">
                  Jam input:{" "}
                  {dt.open_time && dt.close_time
                    ? `${dt.open_time.slice(0, 5)} – ${dt.close_time.slice(0, 5)}`
                    : "24 jam"}{" "}
                  · {dt.officers_per_day} petugas/hari
                </div>
              </div>
              <button onClick={() => deleteDutyType(dt.id)} className="btn btn-danger py-1.5 px-3 text-xs">
                <Trash2 className="w-3.5 h-3.5" /> Hapus
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Kategori Pelanggaran */}
      <section className="card p-5 space-y-4">
        <h2 className="font-bold text-base">Kategori Pelanggaran &amp; Poin</h2>
        <div className="grid grid-cols-1 md:grid-cols-6 gap-2">
          <select
            className="input md:col-span-2"
            value={newVT.dutyId}
            onChange={(e) => setNewVT({ ...newVT, dutyId: e.target.value })}
          >
            {dutyTypes.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>
          <input
            className="input"
            placeholder="Kode (T / AT)"
            value={newVT.code}
            onChange={(e) => setNewVT({ ...newVT, code: e.target.value })}
          />
          <input
            className="input md:col-span-1"
            placeholder="Label pelanggaran"
            value={newVT.label}
            onChange={(e) => setNewVT({ ...newVT, label: e.target.value })}
          />
          <input
            className="input"
            type="number"
            min={0}
            placeholder="Poin"
            value={newVT.points}
            onChange={(e) => setNewVT({ ...newVT, points: Number(e.target.value) })}
          />
          <button onClick={addViolationType} className="btn btn-primary">
            <Plus className="w-4 h-4" /> Tambah
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase text-[var(--text-muted)] border-b border-[var(--border)]">
                <th className="py-2 pr-3">Jenis Piket</th>
                <th className="py-2 pr-3">Kode</th>
                <th className="py-2 pr-3">Label</th>
                <th className="py-2 pr-3">Poin</th>
                <th className="py-2 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {violationTypes.map((vt) => (
                <tr key={vt.id} className="border-b border-[var(--border)]/60">
                  <td className="py-2 pr-3">{dutyTypes.find((d) => d.id === vt.duty_type_id)?.name ?? "-"}</td>
                  <td className="py-2 pr-3 font-mono text-xs font-semibold">{vt.code ?? "-"}</td>
                  <td className="py-2 pr-3 font-medium">{vt.label}</td>
                  <td className="py-2 pr-3">{vt.points}</td>
                  <td className="py-2 text-right">
                    <button onClick={() => deleteViolationType(vt.id)} className="text-[var(--danger)] hover:underline text-xs font-semibold cursor-pointer">
                      Hapus
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
