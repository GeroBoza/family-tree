import { Suspense } from "react";
import { RegisterForm } from "@/components/auth/auth-form";

export default function RegistroPage() {
  return (
    <Suspense fallback={<p className="text-center text-sm">Cargando…</p>}>
      <RegisterForm />
    </Suspense>
  );
}
