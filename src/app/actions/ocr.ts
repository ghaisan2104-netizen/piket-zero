"use server";

import { GoogleGenAI } from "@google/genai";
import { currentProfile } from "@/lib/supabase/server";

export interface OcrScheduleDay {
  weekday: number;
  picName?: string;
  officers: { dutyTypeName?: string; names: string[] }[];
}

export async function parseScheduleImageAction(formData: FormData): Promise<{
  ok: boolean;
  days?: OcrScheduleDay[];
  error?: string;
}> {
  const me = await currentProfile();
  if (!me || (me.role !== "sekretaris" && me.role !== "admin")) {
    return { ok: false, error: "Hanya Sekretaris atau Admin." };
  }
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return { ok: false, error: "GEMINI_API_KEY belum diisi di environment variables." };
  }
  const file = formData.get("image") as File | null;
  if (!file || file.size === 0) {
    return { ok: false, error: "Pilih file gambar jadwal terlebih dahulu." };
  }

  const dutyNames = String(formData.get("dutyNames") ?? "");
  const bytes = Buffer.from(await file.arrayBuffer()).toString("base64");
  const ai = new GoogleGenAI({ apiKey });

  const prompt = `Baca gambar jadwal piket ini dan kembalikan JSON murni (tanpa markdown) dengan format:
{"days":[{"weekday":1,"picName":"Nama PJ jika ada","officers":[{"dutyTypeName":"nama jenis piket","names":["Nama 1","Nama 2"]}]}]}
Keterangan weekday: 1=Senin, 2=Selasa, 3=Rabu, 4=Kamis, 5=Jumat, 6=Sabtu, 7=Minggu.
Jenis piket yang tersedia: ${dutyNames}.
Cocokkan nama jenis piket ke daftar tersebut jika memungkinkan.`;

  try {
    const res = await ai.models.generateContent({
      model: "gemini-3.5-flash-lite",
      contents: [
        {
          role: "user",
          parts: [
            { text: prompt },
            { inlineData: { mimeType: file.type || "image/jpeg", data: bytes } },
          ],
        },
      ],
      config: { responseMimeType: "application/json" },
    });
    const text = res.text ?? "{}";
    const parsed = JSON.parse(text) as { days?: OcrScheduleDay[] };
    return { ok: true, days: parsed.days ?? [] };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Gagal membaca gambar jadwal." };
  }
}
