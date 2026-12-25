import { redirect } from "next/navigation";
import ProfileClient from "@/components/ProfileClient";
import { currentProfile } from "@/lib/supabase/server";

export default async function ProfilePage() {
  const me = await currentProfile();
  if (!me) redirect("/login");
  return <ProfileClient profile={me} />;
}
