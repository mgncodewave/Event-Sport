import Image from "next/image";
import Link from "next/link";
import { messages } from "@/messages/fr";

/** Minimal header for participant pages (replaced by the full navigation of S01 in P04). */
export function SiteHeader({ children, wide = false }: { children?: React.ReactNode; wide?: boolean }) {
  return (
    <header className="bg-navy text-white">
      <div
        className={`mx-auto flex min-h-16 items-center justify-between gap-4 px-4 ${wide ? "max-w-6xl" : "max-w-3xl"}`}
      >
        <Link href="/" className="flex min-h-11 items-center gap-3 font-bold">
          <Image src="/logo-sporting241.png" alt="" width={36} height={36} />
          <span>{messages.app.name}</span>
        </Link>
        {children}
      </div>
    </header>
  );
}
