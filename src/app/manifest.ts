import type { MetadataRoute } from "next";
import { sec_home } from "@/messages/sections/home";

const messages = { home: sec_home } as const;

/**
 * Web app manifest: lets people add Events Sporting to their home screen (PWA). Public pages only start from here;
 * the door app (/accueil) keeps its own offline worker.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Events Sporting",
    short_name: "Events Sporting",
    description: messages.home.metaDescription,
    lang: "fr",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#0B1714",
    theme_color: "#0B1714",
    icons: [
      { src: "/brand/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/brand/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/brand/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
