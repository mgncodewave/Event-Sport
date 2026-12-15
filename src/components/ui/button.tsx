import { Slot } from "@radix-ui/react-slot";
import { Loader2 } from "lucide-react";
import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/cn";
import { sec_ui } from "@/messages/sections/ui";

const messages = { ui: sec_ui } as const;

type Variant = "primary" | "secondary" | "ghost" | "danger" | "light";
type Size = "lg" | "md" | "sm";

const variants: Record<Variant, string> = {
  // One primary per screen (doc 03 §3.4). Ink focus ring: lime would be invisible on lime.
  primary: "bg-lime text-night hover:bg-lime-hover focus-ink",
  secondary: "border-2 border-ink text-ink bg-transparent hover:bg-paper",
  ghost: "text-forest hover:bg-forest-bg",
  danger: "bg-danger text-paper hover:brightness-110",
  // For dark stadium surfaces: white outline, white text.
  light: "border-2 border-white/70 bg-transparent text-white hover:bg-white/10",
};

const sizes: Record<Size, string> = {
  lg: "min-h-14 px-8 text-base shadow-glow", // the main action of a screen: biggest and easiest to hit (Fitts)
  md: "min-h-12 px-6 text-[15px]", // 48 px (doc 03)
  sm: "min-h-11 px-4 text-sm", // 44 px minimum touch target
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  block?: boolean;
  /** Render the child element (e.g. a Link) with button styles. */
  asChild?: boolean;
}

export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  block = false,
  asChild = false,
  className,
  children,
  disabled,
  type,
  ...props
}: ButtonProps) {
  const Comp = asChild ? Slot : "button";
  return (
    <Comp
      {...(asChild ? {} : { type: type ?? "button", disabled: disabled || loading })}
      aria-busy={loading || undefined}
      className={cn(
        "press inline-flex items-center justify-center gap-2 rounded-full font-bold",
        "disabled:cursor-not-allowed disabled:opacity-45 aria-disabled:cursor-not-allowed aria-disabled:opacity-45",
        variants[variant],
        sizes[size],
        block && "w-full",
        className,
      )}
      {...props}
    >
      {asChild ? (
        children
      ) : (
        <>
          {loading && <Loader2 aria-hidden className="size-4 animate-spin" />}
          {loading && <span className="sr-only">{messages.ui.loading}</span>}
          {children}
        </>
      )}
    </Comp>
  );
}
