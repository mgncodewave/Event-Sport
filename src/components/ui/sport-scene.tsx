import type { CSSProperties } from "react";

const line = { fill: "none", strokeLinecap: "round", strokeLinejoin: "round" } as const;

/** Football in thin lines: circle, central pentagon, five seams to the edge. */
function Football() {
  return (
    <svg viewBox="-24 -24 48 48" className="sp-spin size-14 text-white" aria-hidden>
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
    <svg viewBox="0 0 120 80" className="h-24 w-36 text-white" aria-hidden>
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
    <svg viewBox="0 0 60 126" className="h-32 w-[3.75rem] text-[#5b8def]" aria-hidden>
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
    <svg viewBox="-12 -12 24 24" className="size-7 text-cta" aria-hidden>
      <g stroke="currentColor" strokeWidth="1.5" {...line}>
        <circle r="10" />
        <path d="M-8 -6Q0 0 -8 6M8 -6Q0 0 8 6" />
      </g>
    </svg>
  );
}

function Basketball() {
  return (
    <svg viewBox="-24 -24 48 48" className="size-14 text-gold" aria-hidden>
      <g stroke="currentColor" strokeWidth="1.6" {...line}>
        <circle r="22" />
        <path d="M0 -22V22M-22 0H22M-15.5 -15.5Q-6 0 -15.5 15.5M15.5 -15.5Q6 0 15.5 15.5" />
      </g>
    </svg>
  );
}

const style = (values: Record<string, string>) => values as CSSProperties;

/**
 * Sport props drawn in thin lines behind the page: a football kicked toward a goal, a racket returning a tennis ball,
 * a basketball bouncing. Decorative (hidden from assistive tech), CSS only, `transform` and `opacity` only, a few
 * hundred bytes of SVG, no image. The tennis scene is left out on phones; everything stops with "reduce motion".
 */
export function SportScene({ overTrack = false }: { overTrack?: boolean }) {
  return (
    <div aria-hidden className={overTrack ? "sport-scene sport-scene-over" : "sport-scene"}>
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

      <div className="absolute bottom-[5%] left-[5%]">
        <div className="sp-bounce" style={style({ "--sp-h": "clamp(4rem, 17vh, 8rem)" })}>
          <Basketball />
        </div>
        <span className="sp-shadow mx-auto -mt-1 block h-1.5 w-9 rounded-full bg-white/40" />
      </div>
    </div>
  );
}
