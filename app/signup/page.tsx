import { redirect } from "next/navigation";
import { currentAgent } from "@/lib/session";
import AuthForm from "../login/AuthForm";

export default async function SignupPage() {
  if (await currentAgent()) redirect("/dashboard");
  return <AuthForm mode="signup" />;
}
