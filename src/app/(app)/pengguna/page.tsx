import { redirect } from "next/navigation";
import UsersClient from "@/components/UsersClient";
import { currentProfile, supabaseServer } from "@/lib/supabase/server";
import type { Profile } from "@/lib/types";

export default async function UsersPage() {
  const me = await currentProfile();
  if (!me || me.role !== "admin" || !me.organization) redirect("/dashboard");

  const supabase = await supabaseServer();
  const { data } = await supabase
    .from("profiles")
    .select("*")
    .eq("org_id", me.org_id!)
    .order("created_at", { ascending: true });

  return <UsersClient users={(data ?? []) as Profile[]} orgSlug={me.organization.slug} />;
}
