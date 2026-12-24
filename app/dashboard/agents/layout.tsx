import { redirect } from "next/navigation";
import { currentAgent, isAdmin } from "@/lib/session";

// Admins only. Agents who open this address go to their own home page.
export default async function AgentsLayout({ children }: { children: React.ReactNode }) {
  const agent = await currentAgent();
  if (!agent || !isAdmin(agent)) redirect("/dashboard");
  return children;
}
