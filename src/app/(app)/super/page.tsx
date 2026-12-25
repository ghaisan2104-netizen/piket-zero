import { redirect } from "next/navigation";
import SuperClient from "@/components/SuperClient";
import { currentProfile, supabaseServer } from "@/lib/supabase/server";
import type { Organization } from "@/lib/types";

export default async function SuperPage() {
  const me = await currentProfile();
  if (!me || me.role !== "super_admin") redirect("/dashboard");
  const supabase = await supabaseServer();
  const { data } = await supabase.from("organizations").select("*").order("created_at", { ascending: false });
  return <SuperClient organizations={(data ?? []) as Organization[]} />;
}
