import Link from "next/link";
import { redirect } from "next/navigation";
import { currentAgent } from "@/lib/session";
import { LegalFooter, langOf } from "./(public)/LegalShell";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

// Signed-in agents go straight to their dashboard. Everyone else (including Meta's
// reviewers) sees a public page that says what the app does and links the legal pages.
export default async function Home({ searchParams }: Props) {
  if (await currentAgent()) redirect("/dashboard");
  const lang = await langOf(searchParams);
  const en = lang === "en";
  const features = en
    ? [
        ["Listings in 4 steps", "Add photos, price and details. Free photo touch-up and optional AI-written descriptions."],
        ["Post to your Facebook Page", "Log in with Facebook once, pick your Page and publish or schedule the listing as a post."],
        ["Clients and viewings", "Track client needs, follow-up reminders and viewings, with matching listings suggested."],
      ]
    : [
        ["Зараа 4 алхмаар", "Зураг, үнэ, мэдээллээ оруулна. Зураг гэрэлтүүлэх үнэгүй, AI тайлбар бичих боломжтой."],
        ["Facebook Page руу нийтлэх", "Facebook-ээр нэг удаа нэвтэрч, Page-ээ сонгоод зараа шууд эсвэл хуваарьтай нийтэлнэ."],
        ["Үйлчлүүлэгч, үзлэг", "Үйлчлүүлэгчийн хэрэгцээ, дуудлагын сануулга, үзлэгээ хөтөлж, тохирох зарыг санал болгоно."],
      ];
  return (
    <main className="legal">
      <header className="legal-head">
        <span className="legal-brand">Агент Про</span>
        <nav className="legal-lang" aria-label="Language">
          <Link href="/" className={en ? "" : "on"}>Монгол</Link>
          <Link href="/?lang=en" className={en ? "on" : ""}>English</Link>
        </nav>
      </header>
      <section className="landing-hero">
        <h1>
          {en
            ? "A workspace for real estate agents in Mongolia"
            : "Үл хөдлөх хөрөнгийн агентын ажлын орчин"}
        </h1>
        <p>
          {en
            ? "Keep your listings, clients and viewings in one place, and publish listings to the Facebook Pages you manage."
            : "Зар, үйлчлүүлэгч, үзлэгээ нэг дор хөтөлж, өөрийн удирддаг Facebook Page руу зараа нийтэлнэ."}
        </p>
        <Link href="/signup" className="btn primary">{en ? "Sign up" : "Бүртгүүлэх"}</Link>
        <Link href="/login" className="btn ghost">{en ? "Log in" : "Нэвтрэх"}</Link>
      </section>
      <section className="landing-grid">
        {features.map(([title, text]) => (
          <div key={title} className="card">
            <h2>{title}</h2>
            <p className="muted">{text}</p>
          </div>
        ))}
      </section>
      <LegalFooter lang={lang} />
    </main>
  );
}
