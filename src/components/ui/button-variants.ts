import { cva } from "class-variance-authority";

export const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-2xl text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-sage)] focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 h-11 px-5",
  {
    variants: {
      variant: {
        default: "bg-[var(--color-sage)] text-white hover:bg-[var(--color-sage-dark)] shadow-sm",
        secondary: "bg-[var(--color-sage-soft)] text-[var(--color-charcoal)] hover:bg-[var(--color-sage-muted)]",
        outline: "border border-[var(--color-border)] bg-white/70 hover:bg-white text-[var(--color-charcoal)]",
        ghost: "hover:bg-black/5 text-[var(--color-charcoal)]",
        destructive: "bg-red-700 text-white hover:bg-red-800",
      },
    },
    defaultVariants: { variant: "default" },
  },
);
