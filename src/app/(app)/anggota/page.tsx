import { redirect } from "next/navigation";
import MembersClient from "@/components/MembersClient";
import { currentProfile, supabaseServer } from "@/lib/supabase/server";
import type { Group, Member } from "@/lib/types";

export default async function MembersPage() {
  const me = await currentProfile();
  if (!me || me.role !== "admin" || !me.org_id) redirect("/dashboard");

  const supabase = await supabaseServer();
  const [{ data: members }, { data: groups }] = await Promise.all([
    supabase.from("members").select("*").eq("org_id", me.org_id).order("name"),
    supabase.from("groups").select("*").eq("org_id", me.org_id).order("sort").order("name"),
  ]);

  return (
    <MembersClient
      orgId={me.org_id}
      initialMembers={(members ?? []) as Member[]}
      initialGroups={(groups ?? []) as Group[]}
    />
  );
}
