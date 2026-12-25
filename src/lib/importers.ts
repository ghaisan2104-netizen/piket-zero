import { displayName } from "@/lib/names";

export interface ImportedRow {
  name: string;
  group: string | null;
  gender: "L" | "P" | null;
  nis: string | null;
  cohort: string | null;
  source: string; // nama sheet / tabel asal, untuk ditampilkan
}

type Grid = string[][];

const GENERIC_SHEET = /^(sheet|lembar|table|tabel)\s*\d*$/i;

function headerKind(text: string): "name" | "group" | "gender" | "nis" | "no" | null {
  const t = text.trim().toLowerCase();
  if (/^nama( (lengkap|siswa|anggota))?$/.test(t)) return "name";
  if (/^(kelas|kelompok|rombel|regu|sangga)$/.test(t)) return "group";
  if (/^(jk|l\/p|jenis kelamin|gender)$/.test(t)) return "gender";
  if (/^(nis|nisn|nipd|no induk)$/.test(t)) return "nis";
  if (/^(no|no\.|nomor)$/.test(t)) return "no";
  return null;
}

function parseGender(v: string): "L" | "P" | null {
  const t = v.trim().toLowerCase();
  if (["l", "lk", "laki-laki", "laki laki", "putra", "pria"].includes(t)) return "L";
  if (["p", "pr", "perempuan", "putri", "wanita"].includes(t)) return "P";
  return null;
}

/**
 * Ubah satu tabel (grid sel) menjadi baris anggota.
 * Mendukung kop surat di atas header, dan beberapa blok tabel berdampingan
 * (mis. "Resimen Angkatan 4 | Angkatan 5 | Angkatan 6" dalam satu sheet).
 */
export function rowsFromGrid(grid: Grid, sourceName: string): ImportedRow[] {
  const headerIdx = grid.findIndex((row) => row.some((c) => headerKind(c) === "name"));
  if (headerIdx < 0) return [];
  const header = grid[headerIdx];
  const fallbackGroup = GENERIC_SHEET.test(sourceName.trim()) ? null : sourceName.trim();

  // tentukan blok: tiap kolom "nama" adalah satu blok, berakhir sebelum kolom "nama" berikutnya
  const nameCols = header.map((c, i) => (headerKind(c) === "name" ? i : -1)).filter((i) => i >= 0);
  const blocks = nameCols.map((nameCol, b) => {
    const start = b === 0 ? 0 : nameCols[b - 1] + 1;
    const end = b + 1 < nameCols.length ? nameCols[b + 1] : header.length;
    const cols: Partial<Record<"group" | "gender" | "nis", number>> = {};
    for (let i = start; i < end; i++) {
      const k = headerKind(header[i]);
      if (k === "group" || k === "gender" || k === "nis") {
        if (k !== "nis" && i < nameCol - 2) continue; // milik blok sebelumnya
        cols[k] ??= i;
      }
    }
    // judul blok di atas header (mis. "Resimen Angkatan 5")
    let cohort: string | null = null;
    for (let r = headerIdx - 1; r >= 0 && r >= headerIdx - 3; r--) {
      const t = (grid[r][nameCol] || grid[r][nameCol - 1] || "").trim();
      if (t && !/daftar hadir|tahun ajaran|hari\/tanggal/i.test(t)) { cohort = t; break; }
    }
    return { nameCol, cols, cohort };
  });

  const out: ImportedRow[] = [];
  for (let r = headerIdx + 1; r < grid.length; r++) {
    const row = grid[r];
    for (const b of blocks) {
      const raw = (row[b.nameCol] ?? "").trim();
      if (!raw || headerKind(raw) || raw.length < 2 || /^\d+$/.test(raw)) continue;
      const name = displayName(raw);
      if (!name) continue;
      out.push({
        name,
        group: (b.cols.group !== undefined ? row[b.cols.group]?.trim() : "") || fallbackGroup,
        gender: b.cols.gender !== undefined ? parseGender(row[b.cols.gender] ?? "") : null,
        nis: b.cols.nis !== undefined ? row[b.cols.nis]?.trim() || null : null,
        cohort: blocks.length > 1 || b.cohort ? b.cohort : null,
        source: sourceName,
      });
    }
  }
  return out;
}

function cellText(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "object") {
    const o = v as { richText?: { text: string }[]; text?: string; result?: unknown };
    if (o.richText) return o.richText.map((x) => x.text).join("");
    if (o.text) return String(o.text);
    if (o.result !== undefined) return String(o.result);
    return "";
  }
  return String(v);
}

export async function parseExcel(buf: ArrayBuffer): Promise<ImportedRow[]> {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf);
  const rows: ImportedRow[] = [];
  wb.eachSheet((ws) => {
    const grid: Grid = [];
    ws.eachRow({ includeEmpty: true }, (row, r) => {
      const cells: string[] = [];
      for (let c = 1; c <= ws.columnCount; c++) cells.push(cellText(row.getCell(c).value).trim());
      grid[r - 1] = cells;
    });
    for (let i = 0; i < grid.length; i++) grid[i] ??= [];
    rows.push(...rowsFromGrid(grid, ws.name));
  });
  return rows;
}

export async function parseWord(buf: ArrayBuffer): Promise<ImportedRow[]> {
  const mammoth = await import("mammoth");
  const { value: html } = await mammoth.convertToHtml({ arrayBuffer: buf });
  const doc = new DOMParser().parseFromString(html, "text/html");
  const rows: ImportedRow[] = [];
  doc.querySelectorAll("table").forEach((table, i) => {
    // judul tabel = paragraf/heading terdekat sebelum tabel (mis. "X TKJ 1")
    let title = `Tabel ${i + 1}`;
    let prev = table.previousElementSibling;
    while (prev && !prev.textContent?.trim()) prev = prev.previousElementSibling;
    if (prev?.textContent && prev.textContent.trim().length <= 40) title = prev.textContent.trim();
    const grid: Grid = [...table.querySelectorAll("tr")].map((tr) =>
      [...tr.querySelectorAll("td,th")].map((td) => td.textContent?.trim() ?? ""),
    );
    rows.push(...rowsFromGrid(grid, title));
  });
  return rows;
}

export async function parseCsv(text: string): Promise<ImportedRow[]> {
  const Papa = (await import("papaparse")).default;
  const { data } = Papa.parse<string[]>(text.trim(), { skipEmptyLines: true });
  return rowsFromGrid(data, "CSV");
}

export async function parseMemberFile(file: File): Promise<ImportedRow[]> {
  const ext = file.name.split(".").pop()?.toLowerCase();
  if (ext === "xlsx") return parseExcel(await file.arrayBuffer());
  if (ext === "docx") return parseWord(await file.arrayBuffer());
  if (ext === "csv") return parseCsv(await file.text());
  throw new Error("Format belum didukung. Gunakan .xlsx, .docx, atau .csv");
}

/** Level kelas dari nama kelompok: "XI TKJ 1" -> "XI" */
export function levelFromGroup(group: string | null): string | null {
  const m = group?.trim().match(/^(XII|XI|X|IX|VIII|VII|\d{1,2})\b/i);
  return m ? m[1].toUpperCase() : null;
}
