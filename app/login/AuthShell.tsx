import { Logo } from "../components/Logo";
import { CityScene } from "./CityScene";

// Frame shared by login, signup, forgot and reset: the drawing on one side, one task on the other.
export function AuthShell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="auth">
      <div className="auth-scene"><CityScene /></div>
      <div className="auth-card">
        <Logo />
        <h1>{title}</h1>
        {children}
      </div>
    </main>
  );
}
