import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { findLink, hasAgents } from "@/lib/accessLinks";
import { currentAgent } from "@/lib/session";
import { ContactUs } from "../components/ContactUs";
import AuthForm from "../login/AuthForm";
import { AuthShell } from "../login/AuthShell";

// The address can hold a one-time invite, so it must not reach other sites as a referrer.
export const metadata: Metadata = { referrer: "no-referrer" };

// Accounts are for agents who paid: without a valid invite this page only says how to reach us.
export default async function SignupPage({ searchParams }: { searchParams: Promise<{ invite?: string | string[] }> }) {
  if (await currentAgent()) redirect("/dashboard");
  const { invite } = await searchParams;
  const link = await findLink("invite", invite);
  if (link) {
    return (
      <AuthShell title="Бүртгэл үүсгэх">
        <AuthForm mode="signup" token={invite as string} email={link.email} />
      </AuthShell>
    );
  }
  // Empty database: whoever sets the app up makes the first account.
  if (!(await hasAgents())) {
    return (
      <AuthShell title="Анхны бүртгэл үүсгэх">
        <AuthForm mode="signup" />
      </AuthShell>
    );
  }
  return (
    <AuthShell title="Бүртгүүлэх">
      {invite ? (
        <p className="note err-note">Энэ урилгын хугацаа дууссан эсвэл аль хэдийн ашигласан байна. Бидэнтэй холбогдож шинийг аваарай.</p>
      ) : (
        <p className="auth-lead">Бидэнтэй холбогдоорой. Төлбөрөө төлсний дараа бүртгүүлэх холбоосыг тань илгээнэ.</p>
      )}
      <ContactUs />
      <nav className="auth-links">
        <Link href="/login">Нэвтрэх хуудас руу буцах</Link>
        <Link href="/privacy">Нууцлалын бодлого</Link>
      </nav>
    </AuthShell>
  );
}
