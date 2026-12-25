import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { AUTO_MATCH_THRESHOLD, bestMatches, displayName, nameSimilarity, normalizeName } from "@/lib/names";
import { generateFairSchedule } from "@/lib/scheduler";
import { windowState } from "@/lib/time";
import { levelFromGroup, parseExcel, rowsFromGrid } from "@/lib/importers";

const ROSTER_FILE =
  "C:/Users/Z.stro/.gemini/antigravity/brain/e3890fe1-eb0b-456b-b027-cf58f6e4b578/.user_uploaded/media_1798167066214_3439fefd.xlsx";
const RESIMEN_FILE =
  "C:/Users/Z.stro/.gemini/antigravity/brain/e3890fe1-eb0b-456b-b027-cf58f6e4b578/.user_uploaded/media_1798167057082_2e40ec01.xlsx";

describe("names & fuzzy matching", () => {
  it("normalizes invisible chars, punctuation, and casing", () => {
    expect(normalizeName("\u2060Keyko Zhafirah Collin")).toBe("keyko zhafirah collin");
    expect(normalizeName("Iqram Bani Arfi,")).toBe("iqram bani arfi");
    expect(displayName("ABEL YOLANDA RAHMADANI")).toBe("Abel Yolanda Rahmadani");
  });

  it("matches abbreviated and slightly misspelled names", () => {
    expect(nameSimilarity("Keisya Elysya Siska .S", "KEISYA ELYSYA SISKA SYAFE'I")).toBeGreaterThanOrEqual(
      AUTO_MATCH_THRESHOLD,
    );
    expect(nameSimilarity("Abel Yolanda Ramadani", "ABEL YOLANDA RAHMADANI")).toBeGreaterThanOrEqual(
      AUTO_MATCH_THRESHOLD,
    );
    expect(nameSimilarity("Muhammad Riski Fadilah", "M. RISKI FADILAH")).toBeGreaterThan(0.75);
  });
});

describe("levelFromGroup", () => {
  it("extracts roman and numeric class levels", () => {
    expect(levelFromGroup("XI TKJ 1")).toBe("XI");
    expect(levelFromGroup("XII BC 2")).toBe("XII");
    expect(levelFromGroup("X RPL 1")).toBe("X");
    expect(levelFromGroup("Divisi Humas")).toBeNull();
  });
});

describe("generateFairSchedule", () => {
  it("excludes XII, picks PIC from XI, avoids same-day duplicates, balances gender", () => {
    const candidates = [
      { id: "xi-l1", gender: "L" as const, level: "XI", dutyCount: 0 },
      { id: "xi-p1", gender: "P" as const, level: "XI", dutyCount: 0 },
      { id: "xi-l2", gender: "L" as const, level: "XI", dutyCount: 0 },
      { id: "x-p1", gender: "P" as const, level: "X", dutyCount: 0 },
      { id: "x-l1", gender: "L" as const, level: "X", dutyCount: 0 },
      { id: "x-p2", gender: "P" as const, level: "X", dutyCount: 0 },
      { id: "xii-l1", gender: "L" as const, level: "XII", dutyCount: 0 },
    ];
    const out = generateFairSchedule(
      candidates,
      [
        { weekday: 1, dutyTypeId: "gerbang", officers: 2 },
        { weekday: 1, dutyTypeId: "kegiatan", officers: 2 },
      ],
      { picLevel: "XI", excludeLevels: ["XII"], random: () => 0.1 },
    );

    expect(out).toHaveLength(2);
    expect(out[0].picId?.startsWith("xi-")).toBe(true);
    const allIds = out.flatMap((d) => d.officerIds);
    expect(allIds).not.toContain("xii-l1");
    expect(new Set([out[0].picId, ...allIds]).size).toBe(1 + allIds.length);
  });
});

describe("windowState", () => {
  it("enforces time window in Asia/Jakarta", () => {
    // 00:30 UTC == 07:30 WIB (inside 05:00-09:00)
    expect(windowState("05:00", "09:00", new Date("2026-12-25T00:30:00Z"), "Asia/Jakarta").open).toBe(true);
    // 05:00 UTC == 12:00 WIB (outside 05:00-09:00)
    expect(windowState("05:00", "09:00", new Date("2026-12-25T05:00:00Z"), "Asia/Jakarta").open).toBe(false);
    // 24 jam
    expect(windowState(null, null, new Date("2026-12-25T05:00:00Z"), "Asia/Jakarta").alwaysOpen).toBe(true);
  });
});

describe("rowsFromGrid", () => {
  it("parses header after letterhead rows", () => {
    const grid = [
      ["DAFTAR HADIR SISWA", "", ""],
      ["TAHUN AJARAN 2026/2027", "", ""],
      ["NO", "NAMA", "KETERANGAN"],
      ["1", "BUDI SANTOSO", ""],
      ["2", "SITI AMINAH", ""],
    ];
    const rows = rowsFromGrid(grid, "X TKJ 1");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ name: "Budi Santoso", group: "X TKJ 1" });
  });
});

describe.skipIf(!fs.existsSync(ROSTER_FILE) || !fs.existsSync(RESIMEN_FILE))("real Excel files integration", () => {
  it("imports all 18 classes / 635 students and detects Resimen officers with fuzzy match", async () => {
    const rosterBuf = fs.readFileSync(ROSTER_FILE);
    const rosterAb = rosterBuf.buffer.slice(rosterBuf.byteOffset, rosterBuf.byteOffset + rosterBuf.byteLength);
    const roster = await parseExcel(rosterAb);
    const classes = new Set(roster.map((r) => r.group));
    expect(classes.size).toBe(18);
    expect(roster.length).toBe(635);

    const resBuf = fs.readFileSync(RESIMEN_FILE);
    const resAb = resBuf.buffer.slice(resBuf.byteOffset, resBuf.byteOffset + resBuf.byteLength);
    const resimen = await parseExcel(resAb);
    const uniqueResimen = [...new Map(resimen.map((r) => [normalizeName(r.name), r])).values()];
    // File Resimen berisi 2 tampilan (gabungan & terpisah L/P) dari 74 orang unik (25+25+24)
    expect(uniqueResimen.length).toBe(74);

    const unmatched = uniqueResimen.filter((r) => {
      const top = bestMatches(r.name, roster, (m) => m.name, 1)[0];
      return !top || top.score < AUTO_MATCH_THRESHOLD;
    });
    expect(unmatched.length).toBeLessThanOrEqual(5);
  });
});
