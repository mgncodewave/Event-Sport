"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { sec_consent } from "@/messages/sections/consent";

const messages = { consent: sec_consent } as const;

const t = messages.consent;
const KEY = "es-analytics-consent";
type Choice = "granted" | "denied" | "unknown";

declare global {
  interface Window {
    dataLayer?: unknown[];
  }
}

/** Private areas are never measured: back-office, accounts, sign-in. */
const PRIVATE = /^\/(staff|profil|inscriptions|connexion|dev)(\/|$)/;

/**
 * Google Analytics 4 behind an explicit choice (doc 08: consent first). Nothing from Google is loaded before
 * "Accepter"; "Refuser" is as visible as "Accepter" and remembered on this device. IP anonymised, no ad features.
 */
export function Analytics({ measurementId }: { measurementId: string }) {
  const pathname = usePathname();
  const [choice, setChoice] = useState<Choice | null>(null);

  useEffect(() => {
    const stored = window.localStorage.getItem(KEY);
    // Reading storage is only possible after mount (server render has none).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setChoice(stored === "granted" || stored === "denied" ? stored : "unknown");
  }, []);

  useEffect(() => {
    if (choice !== "granted" || document.getElementById("ga4")) return;
    window.dataLayer = window.dataLayer ?? [];
    function gtag(...args: unknown[]) {
      window.dataLayer!.push(args);
    }
    gtag("js", new Date());
    gtag("config", measurementId, {
      anonymize_ip: true,
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
    });
    const script = document.createElement("script");
    script.id = "ga4";
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`;
    document.head.appendChild(script);
  }, [choice, measurementId]);

  if (choice !== "unknown" || PRIVATE.test(pathname)) return null;
  const decide = (value: "granted" | "denied") => {
    window.localStorage.setItem(KEY, value);
    setChoice(value);
  };
  return (
    <section
      aria-label={t.label}
      className="fixed inset-x-3 bottom-24 z-40 mx-auto max-w-xl rounded-card border border-white/15 bg-night/95 p-4 text-sm text-white shadow-lift backdrop-blur-md motion-safe:animate-[fade-up_280ms_cubic-bezier(0.2,0.8,0.2,1)_both] md:bottom-4"
    >
      <p>
        {t.text}{" "}
        <Link href="/confidentialite" className="underline underline-offset-4">
          {t.more}
        </Link>
      </p>
      <div className="mt-3 flex gap-2">
        <Button size="sm" onClick={() => decide("granted")}>
          {t.accept}
        </Button>
        <Button size="sm" variant="light" onClick={() => decide("denied")}>
          {t.refuse}
        </Button>
      </div>
    </section>
  );
}
