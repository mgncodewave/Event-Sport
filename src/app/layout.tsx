import type { Metadata, Viewport } from "next";
import { connection } from "next/server";
import { inter, sora } from "./fonts";
import { ElasticRoot } from "@/components/app/elastic-root";
import { publicEnv } from "@/lib/env";
import { messages } from "@/messages/fr";
import "./globals.css";

export const metadata: Metadata = {
  // Base of every absolute URL in link previews (Open Graph, canonical): the public address of the site.
  metadataBase: new URL(publicEnv().NEXT_PUBLIC_APP_URL),
  title: { default: messages.app.name, template: `%s · ${messages.app.name}` },
  description: messages.home.lead,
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
  return (
    <html lang="fr" data-scroll-behavior="smooth" className={`${inter.variable} ${sora.variable}`}>
      <body className="min-h-dvh">
        <a
          href="#contenu"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-full focus:bg-lime focus:px-4 focus:py-2 focus:font-bold focus:text-ink"
        >
          {messages.app.skipToContent}
        </a>
        <ElasticRoot>{children}</ElasticRoot>
      </body>
    </html>
  );
}
