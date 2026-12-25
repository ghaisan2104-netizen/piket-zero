import { redirect } from "next/navigation";
import InputClient from "@/components/InputClient";
import { currentProfile, supabaseServer } from "@/lib/supabase/server";
import { dayRangeISO, partsInZone } from "@/lib/time";
import type { DutyType, Group, Member, Violation, ViolationType } from "@/lib/types";

export default async function InputPage() {
  const me = await currentProfile();
  if (!me || !me.organization) redirect("/login");
  if (me.role !== "petugas" && me.role !== "admin") redirect("/dashboard");

  const org = me.organization;
  const today = partsInZone(new Date(), org.timezone).date;
  const range = dayRangeISO(today, org.timezone);
  const supabase = await supabaseServer();

  const [{ data: dutyTypes }, { data: violationTypes }, { data: groups }, { data: members }, { data: recent }] =
    await Promise.all([
      supabase.from("duty_types").select("*").eq("org_id", org.id).order("sort"),
      supabase.from("violation_types").select("*").eq("org_id", org.id).order("sort"),
      supabase.from("groups").select("*").eq("org_id", org.id).order("sort").order("name"),
      supabase.from("members").select("*").eq("org_id", org.id).order("name"),
      supabase
        .from("violations")
        .select("*")
        .eq("org_id", org.id)
        .gte("recorded_at", range.from)
        .lte("recorded_at", range.to)
        .order("recorded_at", { ascending: false }),
    ]);

  return (
    <InputClient
      org={org}
      role={me.role}
      dutyTypes={(dutyTypes ?? []) as DutyType[]}
      violationTypes={(violationTypes ?? []) as ViolationType[]}
      groups={(groups ?? []) as Group[]}
      members={(members ?? []) as Member[]}
      initialToday={(recent ?? []) as Violation[]}
    />
  );
}
