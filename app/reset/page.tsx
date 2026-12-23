import type { Metadata } from "next";
import Link from "next/link";
import { findLink } from "@/lib/accessLinks";
import { ContactUs } from "../components/ContactUs";
import AuthForm from "../login/AuthForm";
import { AuthShell } from "../login/AuthShell";

// The address holds a one-time code, so it must not reach other sites as a referrer.
export const metadata: Metadata = { referrer: "no-referrer" };

export default async function ResetPage({ searchParams }: { searchParams: Promise<{ code?: string | string[] }> }) {
  const { code } = await searchParams;
  const link = await findLink("reset", code);
  return (
    <AuthShell title="Шинэ нууц үг">
      {link ? (
        <AuthForm mode="reset" token={code as string} email={link.email} />
      ) : (
        <>
          <p className="note err-note">Энэ холбоосны хугацаа дууссан эсвэл аль хэдийн ашигласан байна. Бидэнтэй холбогдож шинийг аваарай.</p>
          <ContactUs />
          <nav className="auth-links"><Link href="/login">Нэвтрэх хуудас руу буцах</Link></nav>
        </>
      )}
    </AuthShell>
  );
}
