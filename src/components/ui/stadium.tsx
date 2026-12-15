import type { CSSProperties, ElementType, ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * Night surface with the brand motif: still track lanes at 11 degrees (DESIGN.md §3). Decorative only (aria-hidden),
 * CSS only, nothing moves. `band` draws fewer lanes, behind a page title.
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
  const count = band ? 5 : 9;
  return (
    <Tag className={cn("stadium", band && "stadium-band", className)}>
      <div aria-hidden className="stadium-lanes">
        {Array.from({ length: count }, (_, index) => (
          <span key={index} className="stadium-lane" style={{ "--i": index } as CSSProperties} />
        ))}
      </div>
      {children}
    </Tag>
  );
}
