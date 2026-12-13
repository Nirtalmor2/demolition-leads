import type { Metadata } from "next";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "כניסה · BNZ Demolition" };

export default function LoginPage() {
  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-dashboard-bg px-4">
      {/* רקע חתימה: גרדיאנט navy רך + עיגולים דקורטיביים, כמו הכותרת במערכת */}
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,var(--secondary-color)_0%,transparent_60%)] opacity-40" />
      <div aria-hidden className="pointer-events-none absolute -top-24 -right-24 h-80 w-80 rounded-full bg-white/[0.04]" />
      <div aria-hidden className="pointer-events-none absolute -bottom-32 -left-16 h-96 w-96 rounded-full bg-[var(--dashboard-accent)]/[0.06]" />
      <LoginForm />
    </main>
  );
}
