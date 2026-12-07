/**
 * Team photo of the home page: a REAL photo only (no stock picture, no generated face). While it is `null`, the
 * section is not shown. Put the file in /public/team/ (WebP, 1200 px wide at most) and describe it in `alt`.
 */
export interface TeamPhoto {
  src: string;
  width: number;
  height: number;
  alt: string;
  caption: string;
}

export const teamPhoto: TeamPhoto | null = null;
