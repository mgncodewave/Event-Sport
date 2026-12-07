import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/features/catalog/share";
import { publicEnv } from "@/lib/env";

/** Search engines may read the public site; the back-office, accounts and API stay out of their index. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: ["/staff", "/api", "/profil", "/connexion", "/styleguide", "/merci"] },
    ],
    sitemap: absoluteUrl("/sitemap.xml", publicEnv().NEXT_PUBLIC_APP_URL),
  };
}
