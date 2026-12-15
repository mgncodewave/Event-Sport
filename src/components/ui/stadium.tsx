import type { ElementType, ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * Night surface with the brand motif: still track lanes at 11 degrees, painted in CSS (DESIGN.md §3). Decorative
 * only, nothing moves. `band` spaces the lanes wider, behind a page title.
 */
export function Stadium({
  as: Tag = "div",
  band = false,
  className,
  children,
}: {
  as?: ElementType;
  band?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return <Tag className={cn("stadium", band && "stadium-band", className)}>{children}</Tag>;
}
