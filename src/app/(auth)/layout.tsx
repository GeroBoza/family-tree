import Link from "next/link";
import { APP_NAME } from "@/lib/brand";

export const instant = false;

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-full flex-1 items-center justify-center px-4 py-12">
      <div aria-hidden className="pointer-events-none absolute inset-0 board-dots opacity-60" />
      <div className="relative w-full max-w-md">
        <Link
          href="/"
          className="mb-8 block text-center font-[family-name:var(--font-display)] text-4xl tracking-tight text-[var(--color-charcoal)]"
        >
          {APP_NAME}
        </Link>
        {children}
      </div>
    </div>
  );
}
