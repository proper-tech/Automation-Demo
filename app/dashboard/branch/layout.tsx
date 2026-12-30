import { redirect } from "next/navigation";
import { hasSamples } from "@/lib/samples";
import { currentAgent, managedBranch, roleOf } from "@/lib/session";

// Brokers, and admins who belong to a branch or have samples loaded. Everyone else goes to their own home page.
export default async function BranchLayout({ children }: { children: React.ReactNode }) {
  const agent = await currentAgent();
  if (!agent || roleOf(agent) === "agent") redirect("/dashboard");
  if (!managedBranch(agent) && !(await hasSamples(agent.id))) redirect("/dashboard");
  return children;
}
