import { Suspense } from "react";
import { LoginForm } from "@/components/auth/auth-form";

export default function LoginPage() {
  return (
    <Suspense fallback={<p className="text-center text-sm">Cargando…</p>}>
      <LoginForm />
    </Suspense>
  );
}
