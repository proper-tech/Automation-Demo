import { Logo } from "../components/Logo";

// Frame shared by login, signup, forgot and reset: the photo on one side, one task on the other.
export function AuthShell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="auth">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="auth-photo" src="/login-penthouse.jpg" alt="" />
      <div className="auth-card">
        <Logo />
        <h1>{title}</h1>
        {children}
      </div>
    </main>
  );
}
