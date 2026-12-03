import Link from "next/link";
import { APP_NAME, APP_TAGLINE } from "@/lib/brand";
import { Button } from "@/components/ui/button";

export default function HomePage() {
  return (
    <main className="relative flex min-h-full flex-1 flex-col overflow-hidden">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 board-dots opacity-70"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -right-24 top-10 h-72 w-72 rounded-full bg-[var(--color-sage-soft)] blur-3xl"
      />
      <div className="relative mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-6 py-16">
        <p className="mb-4 text-sm uppercase tracking-[0.2em] text-[var(--color-sage-dark)]">
          Árboles familiares
        </p>
        <h1 className="font-[family-name:var(--font-display)] text-5xl leading-tight tracking-tight sm:text-7xl">
          {APP_NAME}
        </h1>
        <p className="mt-5 max-w-xl text-lg text-neutral-600">{APP_TAGLINE}</p>
        <div className="mt-10 flex flex-wrap gap-3">
          <Button asChild size="lg">
            <Link href="/registro">Crear cuenta</Link>
          </Button>
          <Button asChild variant="outline" size="lg">
            <Link href="/login">Iniciar sesión</Link>
          </Button>
        </div>
      </div>
    </main>
  );
}
