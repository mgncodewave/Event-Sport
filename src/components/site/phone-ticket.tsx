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
        "relative w-60 rounded-[2.6rem] border-[7px] border-night bg-night shadow-lift ring-1 ring-white/10",
        className,
      )}
    >
      <div className="absolute top-2 left-1/2 z-10 h-5 w-20 -translate-x-1/2 rounded-full bg-night" />
      <div className="overflow-hidden rounded-[2.1rem] bg-paper text-ink">
        <div className="bg-ink px-4 pt-8 pb-3">
          <BrandLogo size="sm" />
        </div>
        <div className="flex flex-col items-center gap-3 px-5 pt-4 pb-3">
          <p className="bib-label text-base">{t.title}</p>
          <svg viewBox={`0 0 ${size} ${size}`} className="size-36 rounded-lg bg-white p-1" shapeRendering="crispEdges">
            <path d={d} className="fill-ink" />
          </svg>
          <p className="flex items-center gap-2 rounded-full bg-lime px-4 py-2 font-bold text-night">
            <CheckCircle2 className="size-5" />
            {t.valid}
          </p>
          <p className="text-sm text-muted">{t.hint}</p>
        </div>
        <div className="h-6 bg-ink" />
      </div>
    </div>
  );
}
