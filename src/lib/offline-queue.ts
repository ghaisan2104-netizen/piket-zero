import { openDB, type IDBPDatabase } from "idb";
import { supabaseBrowser } from "@/lib/supabase/client";

/** Antrean input offline: disimpan di IndexedDB lalu dikirim saat online. */
export interface QueuedViolation {
  client_id: string;
  org_id: string;
  duty_type_id: string;
  member_id: string | null;
  member_name: string;
  group_name: string | null;
  violation_type_ids: string[];
  note: string | null;
  recorded_at: string;
}

let dbPromise: Promise<IDBPDatabase> | null = null;
function db() {
  dbPromise ??= openDB("piket-zero", 1, {
    upgrade(d) {
      d.createObjectStore("queue", { keyPath: "client_id" });
    },
  });
  return dbPromise;
}

export async function enqueue(v: QueuedViolation) {
  await (await db()).put("queue", v);
  notify();
}

export async function queued(): Promise<QueuedViolation[]> {
  return (await db()).getAll("queue");
}

export interface FlushResult { sent: number; failed: { item: QueuedViolation; message: string }[] }

export async function flushQueue(): Promise<FlushResult> {
  const items = await queued();
  const supabase = supabaseBrowser();
  const result: FlushResult = { sent: 0, failed: [] };
  for (const item of items) {
    const { error } = await supabase.from("violations").insert(item);
    // 23505 = sudah pernah terkirim (client_id unik) -> anggap berhasil
    if (!error || error.code === "23505") {
      await (await db()).delete("queue", item.client_id);
      result.sent++;
    } else if (error.message.includes("Failed to fetch")) {
      break; // masih offline
    } else {
      result.failed.push({ item, message: error.message });
      await (await db()).delete("queue", item.client_id);
    }
  }
  notify();
  return result;
}

/** Simpan pelanggaran: langsung ke server bila online, ke antrean bila offline. */
export async function saveViolation(v: QueuedViolation): Promise<"sent" | "queued"> {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    await enqueue(v);
    return "queued";
  }
  const { error } = await supabaseBrowser().from("violations").insert(v);
  if (!error) return "sent";
  if (error.message.includes("Failed to fetch")) {
    await enqueue(v);
    return "queued";
  }
  throw new Error(error.message);
}

const listeners = new Set<() => void>();
export function onQueueChange(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
function notify() {
  listeners.forEach((fn) => fn());
}
