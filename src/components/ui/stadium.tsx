import type { CSSProperties, ElementType, ReactNode } from "react";
import { SportScene } from "@/components/ui/sport-scene";
import { cn } from "@/lib/cn";

/** Lane colors: green, gold and blue are the Gabonese flag; white keeps it calm. */
const lanes: { color: string; time: number; delay: number }[] = [
  { color: "#b8f23b", time: 9, delay: 0.5 },
  { color: "#ffffff", time: 12, delay: 2.2 },
  { color: "#ff704d", time: 10, delay: 1.1 },
  { color: "#6fcf5f", time: 13, delay: 3.6 },
  { color: "#b8f23b", time: 11, delay: 5.2 },
  { color: "#ff704d", time: 9.5, delay: 4.1 },
  { color: "#ffffff", time: 14, delay: 6.8 },
  { color: "#6fcf5f", time: 10.5, delay: 7.6 },
  { color: "#b8f23b", time: 12.5, delay: 8.9 },
];

/**
 * Dark "stadium" surface: night-blue gradient, lane lines and light streaks that run along them.
 * Decorative only (aria-hidden), CSS only, no client JavaScript. `band` is the quieter variant used
 * behind page titles in the back-office; the default is for the home page and the sign-in screens.
 */
export function Stadium({
  as: Tag = "div",
  band = false,
  sports = false,
  className,
  children,
}: {
  as?: ElementType;
  band?: boolean;
  /**
   * Adds the animated sport props behind the content (see SportScene). "over-track" puts them above a TrackScene
   * (which would hide them) but still below the content, which must then sit at z-10.
   */
  sports?: boolean | "over-track";
  className?: string;
  children: ReactNode;
}) {
  const shown = band ? lanes.slice(0, 5) : lanes;
  return (
    <Tag className={cn("stadium", band && "stadium-band", className)}>
      <div aria-hidden className="stadium-lanes">
        {shown.map((lane, index) => (
          <span
            key={index}
            className="stadium-lane"
            style={
              {
                "--i": index,
                "--lane-color": lane.color,
                "--lane-time": `${lane.time}s`,
                "--lane-delay": `${lane.delay}s`,
              } as CSSProperties
            }
          />
        ))}
      </div>
      {sports && <SportScene overTrack={sports === "over-track"} compact={band} />}
      {children}
    </Tag>
  );
}
