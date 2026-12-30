import { redirect } from "next/navigation";
import { currentAgent, isAdmin } from "@/lib/session";

// Admins only: listings are posted by the automation, so agents don't need to post by hand.
export default async function ManualPostLayout({ children }: { children: React.ReactNode }) {
  const agent = await currentAgent();
  if (!agent || !isAdmin(agent)) redirect("/dashboard/facebook");
  return children;
}
