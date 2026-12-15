import { CheckCircle2 } from "lucide-react";
import { BrandLogo } from "@/components/app/brand-logo";
import { qrMatrix, qrPath } from "@/features/tickets/qr";
import { cn } from "@/lib/cn";
import { sec_home } from "@/messages/sections/home";

const messages = { home: sec_home } as const;

const t = messages.home.phone;

/**
 * The phone of the brand board: a QR ticket on screen with the lime "validated" pill. The QR code is real and leads to
 * the list of events (`target`), so nothing on it is fake. Decorative for assistive tech: the hero text says it all.
 */
export function PhoneTicket({ target, className }: { target: string; className?: string }) {
  const { d, size } = qrPath(qrMatrix(target));
  return (
    <div
      aria-hidden
      className={cn(
        "relative w-60 rounded-[2.6rem] border-[7px] border-[#050807] bg-[#050807] shadow-[0_40px_80px_-30px_rgb(0_0_0/0.8),0_0_0_1px_rgb(255_255_255/0.08)]",
        className,
      )}
    >
      <div className="absolute top-2 left-1/2 z-10 h-5 w-20 -translate-x-1/2 rounded-full bg-[#050807]" />
      <div className="overflow-hidden rounded-[2.1rem] bg-[#f7f8f4] text-[#0b1714]">
        <div className="bg-[#0b1714] px-4 pt-8 pb-3">
          <BrandLogo size="sm" />
        </div>
        <div className="flex flex-col items-center gap-3 px-5 pt-4 pb-3">
          <p className="font-display text-lg font-bold tracking-tight uppercase">{t.title}</p>
          <svg viewBox={`0 0 ${size} ${size}`} className="size-36 rounded-lg bg-white p-1" shapeRendering="crispEdges">
            <path d={d} fill="#0b1714" />
          </svg>
          <p className="flex items-center gap-2 rounded-full bg-[#b8f23b] px-4 py-2 font-bold text-[#050d0b] shadow-[0_8px_20px_-8px_rgb(184_242_59/0.9)]">
            <CheckCircle2 className="size-5" />
            {t.valid}
          </p>
          <p className="text-sm text-[#4f5a55]">{t.hint}</p>
        </div>
        <div className="relative h-14 overflow-hidden bg-[#0b1714]">
          <span className="absolute bottom-3 -left-6 h-3 w-[140%] -rotate-[8deg] bg-[#b8f23b]" />
          <span className="absolute bottom-0 -left-6 h-2 w-[140%] -rotate-[8deg] bg-[#ff704d]" />
        </div>
      </div>
    </div>
  );
}

/** The diagonal brand strips of the board (lime, coral, green), drawn behind a picture. Decorative. */
export function BrandStrips({ className }: { className?: string }) {
  return (
    <div aria-hidden className={cn("pointer-events-none absolute inset-0 overflow-hidden", className)}>
      <span className="absolute top-[58%] -left-1/4 h-16 w-[150%] -rotate-[24deg] bg-[linear-gradient(90deg,transparent,#b8f23b_30%,#c9f86a_70%,transparent)] opacity-90" />
      <span className="absolute top-[70%] -left-1/4 h-6 w-[150%] -rotate-[24deg] bg-[linear-gradient(90deg,transparent,#ff704d_35%,#ff704d_65%,transparent)]" />
      <span className="absolute top-[78%] -left-1/4 h-24 w-[150%] -rotate-[24deg] bg-[linear-gradient(90deg,transparent,#1d6b3a_30%,#1b3a2e_80%,transparent)]" />
    </div>
  );
}
