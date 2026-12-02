import type { Metadata, Viewport } from "next";
import { bigShoulders, poppins } from "./fonts";
import { ElasticRoot } from "@/components/app/elastic-root";
import { messages } from "@/messages/fr";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: messages.app.name, template: `%s · ${messages.app.name}` },
  description: messages.home.lead,
  applicationName: messages.app.name,
};

export const viewport: Viewport = {
  themeColor: "#000C30",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" data-scroll-behavior="smooth" className={`${poppins.variable} ${bigShoulders.variable}`}>
      <body className="min-h-dvh">
        <a
          href="#contenu"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-full focus:bg-cta focus:px-4 focus:py-2 focus:font-bold focus:text-navy"
        >
          {messages.app.skipToContent}
        </a>
        <ElasticRoot>{children}</ElasticRoot>
      </body>
    </html>
  );
}
