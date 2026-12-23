import Link from "next/link";
import { redirect } from "next/navigation";
import { currentAgent } from "@/lib/session";
import { ContactUs } from "../components/ContactUs";
import { AuthShell } from "../login/AuthShell";

export default async function ForgotPage() {
  if (await currentAgent()) redirect("/dashboard");
  return (
    <AuthShell title="Нууц үгээ мартсан уу?">
      <p className="auth-lead">Бидэнтэй холбогдоорой. Шинэ нууц үг тохируулах холбоосыг тань илгээнэ.</p>
      <ContactUs />
      <nav className="auth-links">
        <Link href="/login">Нэвтрэх хуудас руу буцах</Link>
      </nav>
    </AuthShell>
  );
}
