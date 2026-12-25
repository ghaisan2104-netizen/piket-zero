import { redirect } from "next/navigation";
import HistoryClient from "@/components/HistoryClient";
import { currentProfile, supabaseServer } from "@/lib/supabase/server";
import type { DutyType, Group, ViolationType } from "@/lib/types";

export default async function HistoryPage() {
  const me = await currentProfile();
  if (!me || !me.organization) redirect("/login");
  const supabase = await supabaseServer();

  const [{ data: dutyTypes }, { data: violationTypes }, { data: groups }] = await Promise.all([
    supabase.from("duty_types").select("*").eq("org_id", me.org_id!).order("sort"),
    supabase.from("violation_types").select("*").eq("org_id", me.org_id!).order("sort"),
    supabase.from("groups").select("*").eq("org_id", me.org_id!).order("sort").order("name"),
  ]);

  return (
    <HistoryClient
      org={me.organization}
      role={me.role}
      dutyTypes={(dutyTypes ?? []) as DutyType[]}
      violationTypes={(violationTypes ?? []) as ViolationType[]}
      groups={(groups ?? []) as Group[]}
    />
  );
}
