// Contact line for the legal pages. Says plainly when the operator has not set it up yet.
export function LegalContact({ name, email, lang }: { name: string; email: string; lang: "mn" | "en" }) {
  if (!email) {
    return (
      <p className="note err-note">
        {lang === "mn"
          ? "Холбоо барих имэйл тохируулаагүй байна (CONTACT_EMAIL)."
          : "The contact email has not been set up yet (CONTACT_EMAIL)."}
      </p>
    );
  }
  return (
    <p>
      {name && <strong>{name}: </strong>}
      <a href={`mailto:${email}`}>{email}</a>
    </p>
  );
}
