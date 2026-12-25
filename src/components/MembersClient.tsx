"use client";

import { useMemo, useState } from "react";
import { Upload, Plus, Trash2, CheckCircle2, AlertTriangle, Search, Shield } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { levelFromGroup, parseMemberFile, type ImportedRow } from "@/lib/importers";
import { AUTO_MATCH_THRESHOLD, bestMatches, displayName, normalizeName } from "@/lib/names";
import type { Group, Member } from "@/lib/types";

interface PendingMatch {
  row: ImportedRow;
  suggestions: { member: Member; score: number }[];
  choice: string; // member.id | "new" | "skip"
}

export default function MembersClient({
  orgId,
  initialMembers,
  initialGroups,
}: {
  orgId: string;
  initialMembers: Member[];
  initialGroups: Group[];
}) {
  const supabase = supabaseBrowser();
  const [members, setMembers] = useState(initialMembers);
  const [groups, setGroups] = useState(initialGroups);
  const [search, setSearch] = useState("");
  const [filterGroup, setFilterGroup] = useState("all");
  const [filterOfficer, setFilterOfficer] = useState<"all" | "yes" | "no">("all");
  const [importMode, setImportMode] = useState<"roster" | "officers">("roster");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [pendingMatches, setPendingMatches] = useState<PendingMatch[]>([]);
  const [form, setForm] = useState({ name: "", groupId: "", gender: "" as "" | "L" | "P", nis: "", cohort: "", officer: false });

  const groupMap = useMemo(() => new Map(groups.map((g) => [g.id, g.name])), [groups]);

  const filtered = useMemo(() => {
    const q = normalizeName(search);
    return members.filter((m) => {
      if (q && !m.name_normalized.includes(q)) return false;
      if (filterGroup !== "all" && m.group_id !== filterGroup) return false;
      if (filterOfficer === "yes" && !m.can_be_officer) return false;
      if (filterOfficer === "no" && m.can_be_officer) return false;
      return true;
    });
  }, [members, search, filterGroup, filterOfficer]);

  async function ensureGroups(names: (string | null)[]) {
    const existing = new Map(groups.map((g) => [g.name.toLowerCase(), g]));
    const toAdd = [...new Set(names.filter((x): x is string => Boolean(x?.trim())).map((x) => x.trim()))].filter(
      (n) => !existing.has(n.toLowerCase()),
    );
    if (!toAdd.length) return existing;
    const { data, error } = await supabase
      .from("groups")
      .insert(toAdd.map((name, i) => ({ org_id: orgId, name, level: levelFromGroup(name), sort: groups.length + i + 1 })))
      .select();
    if (error) throw error;
    const added = (data ?? []) as Group[];
    setGroups((prev) => [...prev, ...added]);
    added.forEach((g) => existing.set(g.name.toLowerCase(), g));
    return existing;
  }

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    setErr(null);
    setMsg(null);
    try {
      const rows = await parseMemberFile(file);
      if (!rows.length) {
        setErr("Tidak ditemukan baris nama pada file tersebut. Pastikan ada kolom 'Nama'.");
        setBusy(false);
        return;
      }

      if (importMode === "roster") {
        const gMap = await ensureGroups(rows.map((r) => r.group));
        const existingNorm = new Set(members.map((m) => `${m.name_normalized}|${m.group_id ?? ""}`));
        const payload = rows
          .map((r) => {
            const g = r.group ? gMap.get(r.group.toLowerCase()) : undefined;
            const norm = normalizeName(r.name);
            const key = `${norm}|${g?.id ?? ""}`;
            if (!norm || existingNorm.has(key)) return null;
            existingNorm.add(key);
            return {
              org_id: orgId,
              group_id: g?.id ?? null,
              name: r.name,
              name_normalized: norm,
              nis: r.nis,
              gender: r.gender,
              cohort: r.cohort,
              can_be_officer: false,
            };
          })
          .filter((x): x is NonNullable<typeof x> => x !== null);

        if (payload.length) {
          const { data, error } = await supabase.from("members").insert(payload).select();
          if (error) throw error;
          setMembers((prev) => [...prev, ...((data ?? []) as Member[])]);
        }
        setMsg(`Import selesai: ${payload.length} anggota baru ditambahkan (${rows.length - payload.length} duplikat dilewati).`);
      } else {
        // Import petugas (Resimen) dengan fuzzy match ke roster
        const seen = new Set<string>();
        const uniqueRows = rows.filter((r) => {
          const k = normalizeName(r.name);
          if (!k || seen.has(k)) return false;
          seen.add(k);
          return true;
        });

        let autoMatched = 0;
        const review: PendingMatch[] = [];
        for (const r of uniqueRows) {
          const top = bestMatches(r.name, members, (m) => m.name, 3);
          if (top[0] && top[0].score >= AUTO_MATCH_THRESHOLD) {
            const target = top[0].item;
            await supabase
              .from("members")
              .update({
                can_be_officer: true,
                gender: target.gender ?? r.gender,
                cohort: r.cohort ?? target.cohort,
              })
              .eq("id", target.id);
            setMembers((prev) =>
              prev.map((m) =>
                m.id === target.id
                  ? { ...m, can_be_officer: true, gender: m.gender ?? r.gender, cohort: r.cohort ?? m.cohort }
                  : m,
              ),
            );
            autoMatched++;
          } else {
            review.push({
              row: r,
              suggestions: top.map((t) => ({ member: t.item, score: t.score })),
              choice: top[0] && top[0].score >= 0.72 ? top[0].item.id : "new",
            });
          }
        }
        setPendingMatches(review);
        setMsg(
          `Petugas dicocokkan otomatis: ${autoMatched} orang.` +
            (review.length ? ` ${review.length} nama perlu dikonfirmasi di bawah.` : ""),
        );
      }
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : "Gagal membaca file.");
    } finally {
      setBusy(false);
    }
  }

  async function applyPendingMatches() {
    setBusy(true);
    setErr(null);
    try {
      const gMap = await ensureGroups(pendingMatches.filter((p) => p.choice === "new").map((p) => p.row.group));
      for (const p of pendingMatches) {
        if (p.choice === "skip") continue;
        if (p.choice === "new") {
          const g = p.row.group ? gMap.get(p.row.group.toLowerCase()) : undefined;
          const { data, error } = await supabase
            .from("members")
            .insert({
              org_id: orgId,
              group_id: g?.id ?? null,
              name: p.row.name,
              name_normalized: normalizeName(p.row.name),
              gender: p.row.gender,
              cohort: p.row.cohort,
              can_be_officer: true,
            })
            .select()
            .single();
          if (error) throw error;
          setMembers((prev) => [...prev, data as Member]);
        } else {
          const target = members.find((m) => m.id === p.choice);
          if (!target) continue;
          await supabase
            .from("members")
            .update({
              can_be_officer: true,
              gender: target.gender ?? p.row.gender,
              cohort: p.row.cohort ?? target.cohort,
            })
            .eq("id", target.id);
          setMembers((prev) =>
            prev.map((m) =>
              m.id === target.id
                ? { ...m, can_be_officer: true, gender: m.gender ?? p.row.gender, cohort: p.row.cohort ?? m.cohort }
                : m,
            ),
          );
        }
      }
      setPendingMatches([]);
      setMsg("Semua konfirmasi petugas selesai disimpan.");
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : "Gagal menyimpan konfirmasi.");
    } finally {
      setBusy(false);
    }
  }

  async function addManual(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim()) return;
    const name = displayName(form.name);
    const { data, error } = await supabase
      .from("members")
      .insert({
        org_id: orgId,
        group_id: form.groupId || null,
        name,
        name_normalized: normalizeName(name),
        gender: form.gender || null,
        nis: form.nis.trim() || null,
        cohort: form.cohort.trim() || null,
        can_be_officer: form.officer,
      })
      .select()
      .single();
    if (error) return setErr(error.message);
    setMembers((prev) => [...prev, data as Member]);
    setForm({ name: "", groupId: form.groupId, gender: "", nis: "", cohort: "", officer: false });
    setMsg(`"${name}" ditambahkan.`);
  }

  async function toggleOfficer(m: Member) {
    const { error } = await supabase.from("members").update({ can_be_officer: !m.can_be_officer }).eq("id", m.id);
    if (error) return setErr(error.message);
    setMembers((prev) => prev.map((x) => (x.id === m.id ? { ...x, can_be_officer: !x.can_be_officer } : x)));
  }

  async function removeMember(id: string) {
    const { error } = await supabase.from("members").delete().eq("id", id);
    if (error) return setErr(error.message);
    setMembers((prev) => prev.filter((x) => x.id !== id));
  }

  const officerCount = members.filter((m) => m.can_be_officer).length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">Data Anggota &amp; Petugas</h1>
        <p className="text-sm text-[var(--text-muted)]">
          Total: <b>{members.length}</b> anggota · <b>{groups.length}</b> kelas · <b>{officerCount}</b> petugas piket
        </p>
      </div>

      {msg && (
        <div className="rounded-xl bg-[var(--accent-soft)] text-[var(--accent-text)] px-4 py-2.5 text-sm font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" /> {msg}
        </div>
      )}
      {err && (
        <div className="rounded-xl bg-[var(--danger-soft)] text-[var(--danger)] px-4 py-2.5 text-sm font-semibold">
          {err}
        </div>
      )}

      {/* Smart Import Card */}
      <section className="card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-bold text-base flex items-center gap-2">
              <Upload className="w-4 h-4 text-[var(--accent)]" /> Import Excel / Word / CSV
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Mendukung file multi-sheet (1 sheet = 1 kelas) dan tabel berdampingan (seperti daftar Resimen).
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setImportMode("roster")}
              className={`btn text-xs py-2 ${importMode === "roster" ? "btn-primary" : "btn-ghost"}`}
            >
              1. Daftar Siswa / Anggota
            </button>
            <button
              type="button"
              onClick={() => setImportMode("officers")}
              className={`btn text-xs py-2 ${importMode === "officers" ? "btn-primary" : "btn-ghost"}`}
            >
              2. Daftar Petugas (Resimen)
            </button>
          </div>
        </div>

        <label className="flex flex-col items-center justify-center border-2 border-dashed border-[var(--border)] rounded-2xl p-6 cursor-pointer hover:border-[var(--accent)] transition-colors bg-[var(--surface-muted)]/40">
          <Upload className="w-6 h-6 text-[var(--accent)] mb-2" />
          <span className="text-sm font-semibold">
            {busy
              ? "Memproses file..."
              : importMode === "roster"
                ? "Pilih file daftar siswa (.xlsx / .docx / .csv)"
                : "Pilih file daftar petugas Resimen (.xlsx / .docx / .csv)"}
          </span>
          <span className="text-xs text-[var(--text-muted)] mt-1">
            {importMode === "officers"
              ? "Nama dicocokkan otomatis ke daftar siswa (fuzzy match ≥85%)."
              : "Kelas dibuat otomatis dari nama sheet atau kolom Kelas."}
          </span>
          <input type="file" accept=".xlsx,.docx,.csv" className="hidden" onChange={handleFile} disabled={busy} />
        </label>
      </section>

      {/* Review queue for fuzzy matches */}
      {pendingMatches.length > 0 && (
        <section className="card p-5 space-y-4 border-amber-400/60">
          <h2 className="font-bold text-base flex items-center gap-2 text-[var(--warn)]">
            <AlertTriangle className="w-4 h-4" /> Konfirmasi Pencocokan Nama Petugas ({pendingMatches.length})
          </h2>
          <div className="space-y-3">
            {pendingMatches.map((p, idx) => (
              <div key={idx} className="grid grid-cols-1 md:grid-cols-2 gap-3 p-3 rounded-xl bg-[var(--surface-muted)] border border-[var(--border)] items-center">
                <div>
                  <div className="font-semibold text-sm">{p.row.name}</div>
                  <div className="text-xs text-[var(--text-muted)]">
                    {p.row.group ?? "-"} · {p.row.gender ?? "-"} · {p.row.cohort ?? "-"}
                  </div>
                </div>
                <select
                  className="input text-sm"
                  value={p.choice}
                  onChange={(e) =>
                    setPendingMatches((prev) => prev.map((x, i) => (i === idx ? { ...x, choice: e.target.value } : x)))
                  }
                >
                  {p.suggestions.map((s) => (
                    <option key={s.member.id} value={s.member.id}>
                      Cocokkan: {s.member.name} ({groupMap.get(s.member.group_id ?? "") ?? "-"}) — {Math.round(s.score * 100)}%
                    </option>
                  ))}
                  <option value="new">+ Tambahkan sebagai anggota baru</option>
                  <option value="skip">Lewati</option>
                </select>
              </div>
            ))}
          </div>
          <div className="flex gap-2">
            <button onClick={applyPendingMatches} disabled={busy} className="btn btn-primary">
              Simpan Semua Konfirmasi
            </button>
            <button onClick={() => setPendingMatches([])} className="btn btn-ghost">Tutup</button>
          </div>
        </section>
      )}

      {/* Add Manual */}
      <form onSubmit={addManual} className="card p-5 space-y-3">
        <h2 className="font-bold text-base">Tambah Anggota Manual</h2>
        <div className="grid grid-cols-1 md:grid-cols-6 gap-2">
          <input
            className="input md:col-span-2"
            placeholder="Nama lengkap"
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
          <select className="input" value={form.groupId} onChange={(e) => setForm({ ...form, groupId: e.target.value })}>
            <option value="">Pilih kelas...</option>
            {groups.map((g) => (
              <option key={g.id} value={g.id}>{g.name}</option>
            ))}
          </select>
          <select className="input" value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value as "" | "L" | "P" })}>
            <option value="">L / P</option>
            <option value="L">Laki-laki</option>
            <option value="P">Perempuan</option>
          </select>
          <input
            className="input"
            placeholder="Angkatan (opsional)"
            value={form.cohort}
            onChange={(e) => setForm({ ...form, cohort: e.target.value })}
          />
          <button type="submit" className="btn btn-primary">
            <Plus className="w-4 h-4" /> Tambah
          </button>
        </div>
        <label className="inline-flex items-center gap-2 text-xs font-medium text-[var(--text-muted)] cursor-pointer">
          <input type="checkbox" checked={form.officer} onChange={(e) => setForm({ ...form, officer: e.target.checked })} />
          Tandai sebagai calon petugas piket (Resimen)
        </label>
      </form>

      {/* Filter & Table */}
      <div className="card overflow-hidden">
        <div className="p-4 border-b border-[var(--border)] flex flex-wrap gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              className="input pl-9"
              placeholder="Cari nama anggota..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select className="input w-auto" value={filterGroup} onChange={(e) => setFilterGroup(e.target.value)}>
            <option value="all">Semua Kelas</option>
            {groups.map((g) => (
              <option key={g.id} value={g.id}>{g.name}</option>
            ))}
          </select>
          <select className="input w-auto" value={filterOfficer} onChange={(e) => setFilterOfficer(e.target.value as "all" | "yes" | "no")}>
            <option value="all">Semua Status</option>
            <option value="yes">Petugas Piket saja</option>
            <option value="no">Bukan Petugas</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase text-[var(--text-muted)] border-b border-[var(--border)] bg-[var(--surface-muted)]/50">
                <th className="p-3">Nama</th>
                <th className="p-3">Kelas</th>
                <th className="p-3">JK</th>
                <th className="p-3">Angkatan</th>
                <th className="p-3">Status Petugas</th>
                <th className="p-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {filtered.slice(0, 150).map((m) => (
                <tr key={m.id} className="border-b border-[var(--border)]/50 hover:bg-[var(--surface-muted)]/30">
                  <td className="p-3 font-medium">{m.name}</td>
                  <td className="p-3">{groupMap.get(m.group_id ?? "") ?? "-"}</td>
                  <td className="p-3">{m.gender ?? "-"}</td>
                  <td className="p-3 text-xs text-[var(--text-muted)]">{m.cohort ?? "-"}</td>
                  <td className="p-3">
                    <button
                      onClick={() => toggleOfficer(m)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold cursor-pointer ${
                        m.can_be_officer
                          ? "bg-[var(--accent-soft)] text-[var(--accent-text)]"
                          : "bg-[var(--surface-muted)] text-[var(--text-muted)]"
                      }`}
                    >
                      <Shield className="w-3 h-3" /> {m.can_be_officer ? "Petugas" : "Anggota"}
                    </button>
                  </td>
                  <td className="p-3 text-right">
                    <button onClick={() => removeMember(m.id)} className="text-[var(--danger)] hover:opacity-70 cursor-pointer">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filtered.length > 150 && (
            <div className="p-3 text-xs text-center text-[var(--text-muted)]">
              Menampilkan 150 dari {filtered.length} hasil. Gunakan filter/pencarian untuk mempersempit.
            </div>
          )}
          {filtered.length === 0 && (
            <div className="p-8 text-center text-sm text-[var(--text-muted)]">Belum ada data anggota.</div>
          )}
        </div>
      </div>
    </div>
  );
}
