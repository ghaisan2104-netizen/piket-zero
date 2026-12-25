import { redirect } from "next/navigation";
import ScheduleClient from "@/components/ScheduleClient";
import { currentProfile, supabaseServer } from "@/lib/supabase/server";
import type { DutyType, Group, Member, Schedule } from "@/lib/types";

export default async function SchedulePage() {
  const me = await currentProfile();
  if (!me || !me.organization) redirect("/login");
  if (me.role !== "sekretaris" && me.role !== "admin") redirect("/dashboard");

  const supabase = await supabaseServer();
  const [{ data: dutyTypes }, { data: officers }, { data: groups }, { data: schedules }] = await Promise.all([
    supabase.from("duty_types").select("*").eq("org_id", me.org_id!).order("sort"),
    supabase.from("members").select("*").eq("org_id", me.org_id!).eq("can_be_officer", true).order("name"),
    supabase.from("groups").select("*").eq("org_id", me.org_id!).order("sort").order("name"),
    supabase.from("schedules").select("*").eq("org_id", me.org_id!),
  ]);

  return (
    <ScheduleClient
      org={me.organization}
      dutyTypes={(dutyTypes ?? []) as DutyType[]}
      officers={(officers ?? []) as Member[]}
      groups={(groups ?? []) as Group[]}
      initialSchedules={(schedules ?? []) as Schedule[]}
    />
  );
}
