import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { hasSamples } from "@/lib/samples";
import { currentAgent, publicAgent } from "@/lib/session";
import AppShell from "./AppShell";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const agent = await currentAgent();
  if (!agent) redirect("/login");
  // Admins see the admin menu unless they switched to their own agent work (AppShell).
  const asAgent = (await cookies()).get("view")?.value === "agent";
  return <AppShell agent={publicAgent(agent)} asAgent={asAgent} samples={await hasSamples(agent.id)}>{children}</AppShell>;
}
