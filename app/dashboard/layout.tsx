import { redirect } from "next/navigation";
import { currentAgent, isAdmin, publicAgent } from "@/lib/session";
import AppShell from "./AppShell";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const agent = await currentAgent();
  if (!agent) redirect("/login");
  return <AppShell agent={publicAgent(agent)} admin={isAdmin(agent)}>{children}</AppShell>;
}
