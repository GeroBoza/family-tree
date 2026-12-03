import { Suspense } from "react";
import { ResetForm } from "@/components/auth/auth-form";

export default function RestablecerPage() {
  return (
    <Suspense fallback={<p className="text-center text-sm">Cargando…</p>}>
      <ResetForm />
    </Suspense>
  );
}
