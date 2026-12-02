import localFont from "next/font/local";

/**
 * Poppins, self-hosted (no external font service), latin subset already applied to the files.
 * Weights: Regular 400, Medium 500, Bold 700 (+ Bold Italic for hero and section titles, doc 03 §3.2).
 */
export const poppins = localFont({
  src: [
    { path: "./fonts/Poppins-Regular.woff2", weight: "400", style: "normal" },
    { path: "./fonts/Poppins-Medium.woff2", weight: "500", style: "normal" },
    { path: "./fonts/Poppins-Bold.woff2", weight: "700", style: "normal" },
    { path: "./fonts/Poppins-BoldItalic.woff2", weight: "700", style: "italic" },
  ],
  variable: "--font-poppins",
  display: "swap",
  fallback: ["system-ui", "Arial", "sans-serif"],
});

/**
 * Big Shoulders Display ExtraBold (SIL OFL), self-hosted, latin subset (covers all French accents).
 * Display face only: hero and section titles, event dates, ticket numbers. Body text stays Poppins (doc 03).
 */
export const bigShoulders = localFont({
  src: [{ path: "./fonts/BigShouldersDisplay-ExtraBold.woff2", weight: "800", style: "normal" }],
  variable: "--font-big-shoulders",
  display: "swap",
  fallback: ["Arial Narrow", "Impact", "sans-serif"],
});
