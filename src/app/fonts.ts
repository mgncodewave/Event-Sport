import localFont from "next/font/local";

/**
 * Charte Events Sporting (D-094): Sora Bold for titles and figures, Inter for everything you read or tap.
 * Self-hosted (no external font service), latin subset, three files in all (budget of CLAUDE.md rule 6).
 * Inter SemiBold serves the 500 to 700 range and Sora Bold the 600 to 800 range, so no weight is ever synthesised.
 */
export const inter = localFont({
  src: [
    { path: "./fonts/Inter-Regular.woff2", weight: "400", style: "normal" },
    { path: "./fonts/Inter-SemiBold.woff2", weight: "500 700", style: "normal" },
  ],
  variable: "--font-inter",
  display: "swap",
  fallback: ["system-ui", "-apple-system", "Segoe UI", "Roboto", "Arial", "sans-serif"],
});

export const sora = localFont({
  src: [{ path: "./fonts/Sora-Bold.woff2", weight: "600 800", style: "normal" }],
  variable: "--font-sora",
  display: "swap",
  fallback: ["system-ui", "Arial", "sans-serif"],
});
