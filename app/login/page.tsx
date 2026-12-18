import { redirect } from "next/navigation";
import { currentAgent } from "@/lib/session";
import AuthForm from "./AuthForm";

export default async function LoginPage() {
  if (await currentAgent()) redirect("/dashboard");
  return <AuthForm mode="login" />;
}
