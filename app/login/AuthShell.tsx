import { Logo } from "../components/Logo";
import { ThemeToggle } from "../components/ThemeToggle";

// Frame shared by login, signup, forgot and reset: the photo fills the page, one task in a box on top.
export function AuthShell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="auth">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="auth-photo" src="/login-penthouse.jpg" alt="" />
      <div className="auth-card">
        <div className="auth-top"><Logo /><ThemeToggle /></div>
        <h1>{title}</h1>
        {children}
      </div>
    </main>
  );
}
