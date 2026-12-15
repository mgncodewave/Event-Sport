import type { Metadata, Viewport } from "next";
import { connection } from "next/server";
import { inter, sora } from "./fonts";
import { ElasticRoot } from "@/components/app/elastic-root";
import { Interactions } from "@/components/app/interactions";
import { Analytics } from "@/components/site/analytics";
import { publicEnv } from "@/lib/env";
import { sec_app } from "@/messages/sections/app";
import { sec_home } from "@/messages/sections/home";
import { sec_og } from "@/messages/sections/og";
import "./globals.css";

const messages = { app: sec_app, home: sec_home, og: sec_og } as const;

export const metadata: Metadata = {
  // Base of every absolute URL in link previews (Open Graph, canonical): the public address of the site.
  metadataBase: new URL(publicEnv().NEXT_PUBLIC_APP_URL),
  title: { default: messages.app.name, template: `%s · ${messages.app.name}` },
  description: messages.home.metaDescription,
  openGraph: {
    type: "website",
    locale: "fr_GA",
    siteName: messages.app.name,
    images: [{ url: "/og-events-sporting.png", width: 1200, height: 630, alt: messages.og.alt }],
  },
  twitter: { card: "summary_large_image" },
  applicationName: messages.app.name,
};

export const instant = false;

export const viewport: Viewport = {
  themeColor: "#0B1714",
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  await connection();
  const gaId = publicEnv().NEXT_PUBLIC_GA_MEASUREMENT_ID;
  return (
    <html lang="fr" data-scroll-behavior="smooth" className={`${inter.variable} ${sora.variable}`}>
      <body className="min-h-dvh">
        <a
          href="#contenu"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-full focus:bg-lime focus:px-4 focus:py-2 focus:font-bold focus:text-night"
        >
          {messages.app.skipToContent}
        </a>
        <ElasticRoot>{children}</ElasticRoot>
        <Interactions />
        {gaId && <Analytics measurementId={gaId} />}
      </body>
    </html>
  );
}
