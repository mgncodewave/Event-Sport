/**
 * Public site settings that are content, not code. Change them here, never in the components.
 */
export interface HeroPhoto {
  /** Path under /public, e.g. "/hero/finale-2026.webp". */
  src: string;
  width: number;
  height: number;
  /** Describes the photo for screen readers. */
  alt: string;
}

/** `null` = the drawn illustration (default). See public/hero/README.md to set a real photo. */
export const heroPhoto: HeroPhoto | null = null;
