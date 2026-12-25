import { redirect } from "next/navigation";
import SettingsClient from "@/components/SettingsClient";
import { currentProfile, supabaseServer } from "@/lib/supabase/server";
import type { DutyType, Group, ViolationType } from "@/lib/types";

export default async function SettingsPage() {
  const me = await currentProfile();
  if (!me || me.role !== "admin" || !me.organization) redirect("/dashboard");

  const supabase = await supabaseServer();
  const [{ data: groups }, { data: dutyTypes }, { data: violationTypes }] = await Promise.all([
    supabase.from("groups").select("*").eq("org_id", me.org_id!).order("sort").order("name"),
    supabase.from("duty_types").select("*").eq("org_id", me.org_id!).order("sort"),
    supabase.from("violation_types").select("*").eq("org_id", me.org_id!).order("sort"),
  ]);

  return (
    <SettingsClient
      org={me.organization}
      groups={(groups ?? []) as Group[]}
      dutyTypes={(dutyTypes ?? []) as DutyType[]}
      violationTypes={(violationTypes ?? []) as ViolationType[]}
    />
  );
}
