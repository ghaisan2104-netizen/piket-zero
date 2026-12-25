export interface Candidate {
  id: string;
  gender: "L" | "P" | null;
  level: string | null;      // X / XI / XII
  dutyCount: number;
}

export interface DaySlot {
  weekday: number;
  dutyTypeId: string;
  officers: number;          // jumlah petugas per hari untuk jenis piket ini
}

export interface DayAssignment {
  weekday: number;
  dutyTypeId: string;
  picId: string | null;
  officerIds: string[];
}

export interface ScheduleOptions {
  picLevel?: string | null;  // level penanggung jawab, mis. "XI"
  excludeLevels?: string[];  // mis. ["XII"]
  random?: () => number;
}

function shuffle<T>(arr: T[], random: () => number): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Acak jadwal yang adil:
 * - yang paling jarang piket didahulukan (dutyCount + tugas yang sudah diberikan di draft ini)
 * - di antara yang hitungannya sama, urutan diacak
 * - tiap hari diusahakan seimbang putra/putri
 * - satu orang tidak dijadwalkan dua kali di hari yang sama
 * - penanggung jawab per hari diambil dari picLevel (dipilih dari yang paling jarang jadi PJ)
 */
export function generateFairSchedule(
  candidates: Candidate[],
  slots: DaySlot[],
  opts: ScheduleOptions = {},
): DayAssignment[] {
  const random = opts.random ?? Math.random;
  const exclude = new Set(opts.excludeLevels ?? []);
  const pool = candidates.filter((c) => !c.level || !exclude.has(c.level));
  const load = new Map(pool.map((c) => [c.id, c.dutyCount]));
  const picLoad = new Map<string, number>();

  const pickLeast = (list: Candidate[], used: Set<string>, loads: Map<string, number>) => {
    const free = list.filter((c) => !used.has(c.id));
    if (!free.length) return null;
    const min = Math.min(...free.map((c) => loads.get(c.id) ?? 0));
    const tied = free.filter((c) => (loads.get(c.id) ?? 0) === min);
    return shuffle(tied, random)[0];
  };

  const weekdays = [...new Set(slots.map((s) => s.weekday))].sort((a, b) => a - b);
  const result: DayAssignment[] = [];

  for (const weekday of weekdays) {
    const usedToday = new Set<string>();
    const daySlots = slots.filter((s) => s.weekday === weekday);

    // penanggung jawab: satu orang per hari, dipakai untuk semua jenis piket hari itu
    let picId: string | null = null;
    if (opts.picLevel) {
      const picPool = pool.filter((c) => c.level === opts.picLevel);
      const pic = pickLeast(picPool, usedToday, picLoad);
      if (pic) {
        picId = pic.id;
        usedToday.add(pic.id);
        picLoad.set(pic.id, (picLoad.get(pic.id) ?? 0) + 1);
        load.set(pic.id, (load.get(pic.id) ?? 0) + 1);
      }
    }

    for (const slot of daySlots) {
      const officerIds: string[] = [];
      for (let i = 0; i < slot.officers; i++) {
        // gantian putra/putri bila tersedia
        const wantGender = i % 2 === 0 ? "L" : "P";
        const byGender = pool.filter((c) => c.gender === wantGender);
        const pick =
          pickLeast(byGender, usedToday, load) ?? pickLeast(pool, usedToday, load);
        if (!pick) break;
        officerIds.push(pick.id);
        usedToday.add(pick.id);
        load.set(pick.id, (load.get(pick.id) ?? 0) + 1);
      }
      result.push({ weekday, dutyTypeId: slot.dutyTypeId, picId, officerIds });
    }
  }
  return result;
}
