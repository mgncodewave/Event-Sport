import { expect, type Page } from "@playwright/test";

/**
 * A page can look fine at the width of the author's screen and still break at another one: a card whose content is
 * wider than the card, a column squeezed until its text leaves it, a header pushed out of its frame. The page itself
 * does not scroll sideways because the rounded frame (overflow hidden) hides the excess, so a scrollWidth check on
 * the document is blind to it. This walks every visible element and reports:
 *  - STICKS: a box that leaves its parent horizontally by more than 2 px;
 *  - WIDER: an element whose content is wider than its own box (and does not scroll or truncate on purpose).
 * Decorations that bleed on purpose carry `data-allow-overflow`, surfaces drawn with absolute pseudo-elements
 * (`.stadium`) are skipped, and so are hidden, fixed and screen-reader-only elements.
 */
export async function layoutProblems(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const problems: string[] = [];
    const pageWidth = document.documentElement.clientWidth;
    if (document.documentElement.scrollWidth > pageWidth + 1) {
      problems.push(`PAGE scrolls sideways: ${document.documentElement.scrollWidth} > ${pageWidth}`);
    }
    const describe = (el: Element) => `${el.tagName.toLowerCase()}.${String(el.className).slice(0, 60)}`;
    for (const el of document.querySelectorAll("body *")) {
      const box = el.getBoundingClientRect();
      if (box.width === 0 || box.height === 0) continue;
      const style = getComputedStyle(el);
      if (style.position === "fixed" || style.visibility === "hidden") continue;
      if (/\bsr-only\b/.test(String(el.className)) || el.closest("[aria-hidden='true'], [data-allow-overflow]"))
        continue;
      const parent = el.parentElement;
      if (parent) {
        const parentBox = parent.getBoundingClientRect();
        const outside = box.right > parentBox.right + 2 || box.left < parentBox.left - 2;
        if (outside && style.position !== "absolute" && getComputedStyle(parent).display !== "contents") {
          problems.push(
            `STICKS ${describe(el)} [${Math.round(box.left)}-${Math.round(box.right)}] out of ` +
              `[${Math.round(parentBox.left)}-${Math.round(parentBox.right)}] "${(el.textContent ?? "").trim().slice(0, 30)}"`,
          );
        }
      }
      const scrollsOnPurpose = /(auto|scroll)/.test(style.overflowX) || style.textOverflow === "ellipsis";
      const isInput =
        el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement;
      if (
        !isInput &&
        !scrollsOnPurpose &&
        style.display !== "inline" &&
        !/\bstadium\b/.test(String(el.className)) &&
        el.clientWidth > 0 &&
        el.scrollWidth > el.clientWidth + 2
      ) {
        problems.push(`WIDER ${describe(el)} content ${el.scrollWidth} px in a box of ${el.clientWidth} px`);
      }
    }
    return problems.slice(0, 12);
  });
}

export async function expectNoLayoutProblems(page: Page) {
  expect(await layoutProblems(page)).toEqual([]);
}
