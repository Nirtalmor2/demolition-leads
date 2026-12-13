import type { Metadata } from "next";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "כניסה · BNZ Demolition" };

export default function LoginPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-dashboard-bg px-4">
      <LoginForm />
    </div>
  );
}
