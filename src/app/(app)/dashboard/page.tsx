import { redirect } from "next/navigation";
import DashboardClient from "@/components/DashboardClient";
import { currentProfile, supabaseServer } from "@/lib/supabase/server";
import { dayRangeISO, partsInZone } from "@/lib/time";
import type { DutyType, Group, Member, Schedule, Violation, ViolationType } from "@/lib/types";

export default async function DashboardPage() {
  const me = await currentProfile();
  if (!me) redirect("/login");
  if (me.role === "super_admin" || !me.organization) redirect("/super");

  const org = me.organization;
  const today = partsInZone(new Date(), org.timezone).date;
  const range = dayRangeISO(today, org.timezone);
  const supabase = await supabaseServer();

  const [
    { data: dutyTypes },
    { data: violationTypes },
    { data: groups },
    { data: violations },
    { data: schedules },
    { data: officers },
    { data: attendance },
  ] = await Promise.all([
    supabase.from("duty_types").select("*").eq("org_id", org.id).order("sort"),
    supabase.from("violation_types").select("*").eq("org_id", org.id).order("sort"),
    supabase.from("groups").select("*").eq("org_id", org.id).order("sort").order("name"),
    supabase
      .from("violations")
      .select("*")
      .eq("org_id", org.id)
      .gte("recorded_at", range.from)
      .lte("recorded_at", range.to)
      .order("recorded_at", { ascending: false }),
    supabase.from("schedules").select("*").eq("org_id", org.id),
    supabase.from("members").select("*").eq("org_id", org.id).eq("can_be_officer", true),
    supabase.from("officer_attendance").select("member_id, status").eq("org_id", org.id).eq("date", today),
  ]);

  return (
    <DashboardClient
      org={org}
      role={me.role}
      dutyTypes={(dutyTypes ?? []) as DutyType[]}
      violationTypes={(violationTypes ?? []) as ViolationType[]}
      groups={(groups ?? []) as Group[]}
      initialViolations={(violations ?? []) as Violation[]}
      schedules={(schedules ?? []) as Schedule[]}
      officers={(officers ?? []) as Member[]}
      initialAttendance={(attendance ?? []) as { member_id: string; status: "hadir" | "izin" | "sakit" | "alpa" }[]}
    />
  );
}
