import type { CSSProperties } from "react";
import { cn } from "@/lib/cn";

const line = { fill: "none", strokeLinecap: "round", strokeLinejoin: "round" } as const;

/** Football in thin lines: circle, central pentagon, five seams to the edge. */
function Football() {
  return (
    <svg viewBox="-24 -24 48 48" className="sp-spin sp-c-line size-14" aria-hidden>
      <g stroke="currentColor" strokeWidth="1.6" {...line}>
        <circle r="22" />
        <polygon points="0,-8 7.6,-2.5 4.7,6.5 -4.7,6.5 -7.6,-2.5" fill="currentColor" fillOpacity="0.35" />
        <path d="M0 -8V-22M7.6 -2.5L20.9 -6.8M4.7 6.5L12.9 17.8M-4.7 6.5L-12.9 17.8M-7.6 -2.5L-20.9 -6.8" />
      </g>
    </svg>
  );
}

/** Goal seen from the front: posts, crossbar and a few net lines. */
function Goal() {
  return (
    <svg viewBox="0 0 120 80" className="sp-c-line h-24 w-36" aria-hidden>
      <g stroke="currentColor" strokeWidth="1.6" {...line}>
        <path d="M4 78V6H116V78" strokeWidth="2.4" />
        <path d="M24 6V78M44 6V78M64 6V78M84 6V78M104 6V78" strokeOpacity="0.45" strokeWidth="1" />
        <path d="M4 26H116M4 46H116M4 66H116" strokeOpacity="0.45" strokeWidth="1" />
      </g>
    </svg>
  );
}

/** Tennis racket in thin lines (head, strings, throat, handle). The origin of the swing is the handle's end. */
function Racket() {
  return (
    <svg viewBox="0 0 60 126" className="sp-c-blue h-32 w-[3.75rem]" aria-hidden>
      <g stroke="currentColor" strokeWidth="1.8" {...line}>
        <ellipse cx="30" cy="34" rx="22" ry="30" strokeWidth="2.6" />
        <path d="M18 8.9V59.1M30 4V64M42 8.9V59.1M11 19H49M8 34H52M11 49H49" strokeOpacity="0.55" strokeWidth="1" />
        <path d="M22 62L28 82M38 62L32 82" />
        <rect x="27" y="82" width="6" height="40" rx="3" />
      </g>
    </svg>
  );
}

function TennisBall() {
  return (
    <svg viewBox="-12 -12 24 24" className="sp-c-ball size-7" aria-hidden>
      <g stroke="currentColor" strokeWidth="1.5" {...line}>
        <circle r="10" />
        <path d="M-8 -6Q0 0 -8 6M8 -6Q0 0 8 6" />
      </g>
    </svg>
  );
}

function Basketball() {
  return (
    <svg viewBox="-24 -24 48 48" className="sp-c-gold size-14" aria-hidden>
      <g stroke="currentColor" strokeWidth="1.6" {...line}>
        <circle r="22" />
        <path d="M0 -22V22M-22 0H22M-15.5 -15.5Q-6 0 -15.5 15.5M15.5 -15.5Q6 0 15.5 15.5" />
      </g>
    </svg>
  );
}

/** Volleyball in thin lines: circle and three curved seams. */
function Volleyball() {
  return (
    <svg viewBox="-24 -24 48 48" className="sp-spin sp-c-blue size-12" aria-hidden>
      <g stroke="currentColor" strokeWidth="1.6" {...line}>
        <circle r="22" />
        <path d="M0 -22Q-16 -4 -4 22M-20 -9Q2 -2 20 -12M20 9Q2 2 -18 14" />
      </g>
    </svg>
  );
}

/** Volleyball net seen from the side: two posts, the tape and a few mesh lines. */
function Net() {
  return (
    <svg viewBox="0 0 112 72" className="sp-c-line h-[4.5rem] w-28" aria-hidden>
      <g stroke="currentColor" strokeWidth="1.6" {...line}>
        <path d="M4 70V4M108 70V4" strokeWidth="2.4" />
        <path d="M4 8H108" strokeWidth="2.4" />
        <path
          d="M4 20H108M4 32H108M20 8V34M36 8V34M52 8V34M68 8V34M84 8V34M100 8V34"
          strokeOpacity="0.5"
          strokeWidth="1"
        />
      </g>
    </svg>
  );
}

/** Stopwatch: the hand sweeps one full turn in six seconds, tick by tick. */
function Stopwatch() {
  return (
    <svg viewBox="-24 -24 48 48" className="sp-c-gold size-14" aria-hidden>
      <g stroke="currentColor" strokeWidth="1.6" {...line}>
        <circle r="17" />
        <path d="M-4 -17.5H4M0 -17.5V-22M13 -12L16 -15" />
        {Array.from({ length: 12 }, (_, index) => (
          <path key={index} d="M0 -14.5V-12.5" transform={`rotate(${index * 30})`} strokeOpacity="0.7" />
        ))}
        <g className="sp-hand">
          <path d="M0 2V-11" strokeWidth="2" />
          <circle r="1.6" fill="currentColor" />
        </g>
      </g>
    </svg>
  );
}

/** Medal on its ribbon, swinging like a pendulum from the top edge. */
function Medal() {
  return (
    <svg viewBox="0 0 48 92" className="sp-c-gold h-24 w-12" aria-hidden>
      <g stroke="currentColor" strokeWidth="1.6" {...line}>
        <path d="M12 0L22 38M36 0L26 38" />
        <circle cx="24" cy="58" r="17" />
        <circle cx="24" cy="58" r="12" strokeOpacity="0.55" strokeWidth="1" />
        <polygon
          points="24,51 25.8,55.6 30.7,55.8 26.9,58.9 28.1,63.7 24,61 19.9,63.7 21.1,58.9 17.3,55.8 22.2,55.6"
          fill="currentColor"
          fillOpacity="0.4"
        />
      </g>
    </svg>
  );
}

/** Bicycle wheel: tyre, rim, eight spokes and a hub. */
function Wheel() {
  return (
    <svg viewBox="-24 -24 48 48" className="sp-roll-spin sp-c-blue size-14" aria-hidden>
      <g stroke="currentColor" strokeWidth="1.6" {...line}>
        <circle r="22" />
        <circle r="18.5" strokeOpacity="0.5" strokeWidth="1" />
        <path d="M0 -18V18M-18 0H18M-12.7 -12.7L12.7 12.7M12.7 -12.7L-12.7 12.7" strokeWidth="1" />
        <circle r="2.5" />
      </g>
    </svg>
  );
}

const style = (values: Record<string, string>) => values as CSSProperties;

/**
 * Sport props drawn in thin lines behind the page: a football kicked toward a goal, a racket returning a tennis ball,
 * a basketball bouncing, a volleyball passed over a net, a stopwatch, a swinging medal and a rolling bicycle wheel.
 * Decorative (hidden from assistive tech), CSS only, `transform` and `opacity` only, a few hundred bytes of SVG, no
 * image. The tennis scene is left out on phones, the medal and the stopwatch on narrow laptops (they would sit behind
 * a button or the title), and everything stops with "reduce motion".
 */
export function SportScene({
  overTrack = false,
  tone = "dark",
  compact = false,
  net = false,
}: {
  /** Above a TrackScene (which would hide the props) but still below the page content. */
  overTrack?: boolean;
  /** `light` redraws the props in navy, blue and gold, very faint, for pale paper. */
  tone?: "dark" | "light";
  /** For a low band behind a page title: only the football, the tennis rally and the medal, so it stays calm. */
  compact?: boolean;
  /**
   * Adds the volleyball passed over a net. It sits in the middle of the first screen, so only a page with a free
   * area there (the home page) asks for it: elsewhere it would end up behind a paragraph.
   */
  net?: boolean;
}) {
  return (
    <div
      aria-hidden
      className={cn("sport-scene", overTrack && "sport-scene-over", tone === "light" && "sport-scene-light")}
    >
      <div className="sp-goal absolute right-[3%] bottom-[12%]">
        <Goal />
      </div>
      <div
        className="sp-kick-x absolute bottom-[12%] left-0"
        style={style({ "--sp-dx": "calc(100cqw - 13rem)", "--sp-h": "clamp(3rem, 15vh, 6rem)" })}
      >
        <div className="sp-kick-y">
          <Football />
        </div>
      </div>

      <div className="absolute top-[13%] left-[47%] hidden md:block">
        <div className="sp-racket">
          <Racket />
        </div>
        <div className="sp-rally-x absolute top-2 left-4" style={style({ "--sp-dx": "min(34cqw, 26rem)" })}>
          <div className="sp-rally-y" style={style({ "--sp-h": "3.5rem" })}>
            <TennisBall />
          </div>
        </div>
      </div>

      <div className="absolute top-0 right-[2.5%] hidden min-[1200px]:block">
        <div className="sp-pendulum">
          <Medal />
        </div>
      </div>

      {!compact && (
        <>
          <div className="absolute bottom-[5%] left-[5%]">
            <div className="sp-bounce" style={style({ "--sp-h": "clamp(4rem, 17vh, 8rem)" })}>
              <Basketball />
            </div>
            <span className="sp-shadow mx-auto -mt-1 block h-1.5 w-9 rounded-full bg-current opacity-40" />
          </div>

          <div className="absolute top-[24%] left-[2%] hidden min-[1280px]:block">
            <Stopwatch />
          </div>

          {net && (
            <div className="absolute top-[52%] left-[46%] hidden lg:block">
              <Net />
              <div
                className="sp-pass-x absolute -top-11 left-1"
                style={style({ "--sp-dx": "3.5rem", "--sp-h": "3.25rem" })}
              >
                <div className="sp-pass-y">
                  <Volleyball />
                </div>
              </div>
            </div>
          )}

          <div
            className="sp-roll-x absolute bottom-[1%] -left-16 hidden md:block"
            style={style({ "--sp-dx": "calc(100cqw + 8rem)" })}
          >
            <Wheel />
          </div>
        </>
      )}
    </div>
  );
}
