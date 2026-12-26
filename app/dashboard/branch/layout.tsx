import { redirect } from "next/navigation";
import { currentAgent, managedBranch } from "@/lib/session";

// Brokers, and admins who belong to a branch. Everyone else goes to their own home page.
export default async function BranchLayout({ children }: { children: React.ReactNode }) {
  const agent = await currentAgent();
  if (!agent || !managedBranch(agent)) redirect("/dashboard");
  return children;
}
