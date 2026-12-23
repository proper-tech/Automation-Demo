import Link from "next/link";
import { redirect } from "next/navigation";
import { currentAgent } from "@/lib/session";
import AuthForm from "./AuthForm";
import { AuthShell } from "./AuthShell";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ reset?: string }> }) {
  if (await currentAgent()) redirect("/dashboard");
  const { reset } = await searchParams;
  return (
    <AuthShell title="Нэвтрэх">
      {reset && <p className="note ok-note" role="status">Нууц үг солигдлоо. Шинэ нууц үгээрээ нэвтэрнэ үү.</p>}
      <AuthForm mode="login" />
      <nav className="auth-links">
        <Link href="/forgot">Нууц үгээ мартсан уу?</Link>
        <Link href="/signup">Шинээр бүртгүүлэх</Link>
      </nav>
    </AuthShell>
  );
}
