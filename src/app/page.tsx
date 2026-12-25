import { redirect } from "next/navigation";
import { currentProfile } from "@/lib/supabase/server";

export default async function HomePage() {
  const profile = await currentProfile();
  if (!profile) redirect("/login");
  if (profile.role === "super_admin") redirect("/super");
  redirect("/dashboard");
}
