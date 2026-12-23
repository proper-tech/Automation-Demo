import { Logo } from "../components/Logo";

// Frame shared by login, signup, forgot and reset: the photo fills the page, one task in a box on top.
export function AuthShell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="auth">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="auth-photo" src="/login-penthouse-wide.jpg" alt="" />
      <div className="auth-card">
        <Logo />
        <h1>{title}</h1>
        {children}
      </div>
    </main>
  );
}
