/**
 * Partners shown on the home page (S01). Empty until the organiser provides names and logos: the page then shows an
 * invitation to become a partner instead of invented logos. To add one: put the logo in `public/partners/` (SVG or
 * WebP, 320 px wide at most) and add a line here. `alt` names the partner for screen readers.
 */
export interface Partner {
  name: string;
  /** Path under /public, e.g. "/partners/exemple.svg". */
  logo: string;
  /** Width and height of the logo file, in pixels (avoids layout shift). */
  width: number;
  height: number;
  /** Partner website, opened in a new tab. Optional. */
  href?: string;
}

export const partners: readonly Partner[] = [];
