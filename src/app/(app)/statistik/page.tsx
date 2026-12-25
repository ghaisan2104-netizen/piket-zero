import { redirect } from "next/navigation";
import StatsClient from "@/components/StatsClient";
import { currentProfile, supabaseServer } from "@/lib/supabase/server";
import type { Group, Violation, ViolationType } from "@/lib/types";

export default async function StatsPage() {
  const me = await currentProfile();
  if (!me || !me.organization) redirect("/login");
  const supabase = await supabaseServer();
  const since = new Date(Date.now() - 180 * 86400_000).toISOString();

  const [{ data: violations }, { data: violationTypes }, { data: groups }, { data: members }] = await Promise.all([
    supabase
      .from("violations")
      .select("*")
      .eq("org_id", me.org_id!)
      .gte("recorded_at", since)
      .order("recorded_at", { ascending: false }),
    supabase.from("violation_types").select("*").eq("org_id", me.org_id!),
    supabase.from("groups").select("*").eq("org_id", me.org_id!).order("sort").order("name"),
    supabase.from("members").select("group_id").eq("org_id", me.org_id!),
  ]);

  const gList = (groups ?? []) as Group[];
  const idToName = new Map(gList.map((g) => [g.id, g.name]));
  const groupSizes: Record<string, number> = {};
  for (const m of members ?? []) {
    const name = idToName.get((m as { group_id: string | null }).group_id ?? "");
    if (name) groupSizes[name] = (groupSizes[name] ?? 0) + 1;
  }

  return (
    <StatsClient
      org={me.organization}
      violations={(violations ?? []) as Violation[]}
      violationTypes={(violationTypes ?? []) as ViolationType[]}
      groups={gList}
      groupSizes={groupSizes}
    />
  );
}
