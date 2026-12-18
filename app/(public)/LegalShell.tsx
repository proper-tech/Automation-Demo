import Link from "next/link";
import { CONTACT_EMAIL, LEGAL_UPDATED, OPERATOR_NAME } from "@/lib/legal";

export type Lang = "mn" | "en";

export async function langOf(searchParams: Promise<Record<string, string | string[] | undefined>>): Promise<Lang> {
  return (await searchParams).lang === "en" ? "en" : "mn";
}

const NAV = [
  { href: "/privacy", mn: "Нууцлалын бодлого", en: "Privacy Policy" },
  { href: "/terms", mn: "Үйлчилгээний нөхцөл", en: "Terms of Service" },
  { href: "/data-deletion", mn: "Өгөгдөл устгах", en: "Data Deletion" },
];

// Public page frame for the legal pages, with a Mongolian / English switch.
export default function LegalShell({
  lang,
  path,
  title,
  extraQuery = "",
  children,
}: {
  lang: Lang;
  path: string;
  title: string;
  extraQuery?: string;
  children: React.ReactNode;
}) {
  const q = (l: Lang) => {
    const parts = [l === "en" ? "lang=en" : "", extraQuery].filter(Boolean);
    return parts.length ? `?${parts.join("&")}` : "";
  };
  return (
    <main className="legal">
      <header className="legal-head">
        <Link href={lang === "en" ? "/?lang=en" : "/"} className="legal-brand">Агент Про</Link>
        <nav className="legal-lang" aria-label="Language">
          <Link href={`${path}${q("mn")}`} className={lang === "mn" ? "on" : ""}>Монгол</Link>
          <Link href={`${path}${q("en")}`} className={lang === "en" ? "on" : ""}>English</Link>
        </nav>
      </header>
      <article className="legal-body">
        <h1>{title}</h1>
        <p className="muted">
          {lang === "en" ? "Last updated" : "Сүүлд шинэчилсэн"}: {LEGAL_UPDATED}
        </p>
        {children}
        <hr />
        <p className="muted">
          {lang === "en" ? "Operator" : "Үйлчилгээ үзүүлэгч"}: {OPERATOR_NAME}
          {CONTACT_EMAIL && (
            <>
              {" · "}
              <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
            </>
          )}
        </p>
      </article>
      <LegalFooter lang={lang} />
    </main>
  );
}

export function LegalFooter({ lang }: { lang: Lang }) {
  return (
    <footer className="legal-foot">
      {NAV.map((n) => (
        <Link key={n.href} href={lang === "en" ? `${n.href}?lang=en` : n.href}>
          {n[lang]}
        </Link>
      ))}
    </footer>
  );
}

export function Contact({ lang }: { lang: Lang }) {
  if (CONTACT_EMAIL) return <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>;
  return <span>{lang === "en" ? "the contact email shown in the app" : "апп дээрх холбоо барих имэйл"}</span>;
}
