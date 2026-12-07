"use client";

import { useEffect } from "react";

/** Restarts a CSS animation class on an element (removing and adding it in the same frame would not replay it). */
function replay(el: Element, className: string) {
  el.classList.remove(className);
  void (el as HTMLElement).offsetWidth;
  el.classList.add(className);
  el.addEventListener("animationend", () => el.classList.remove(className), { once: true });
}

/**
 * Site-wide micro-interactions (D-096), one listener each, nothing per element:
 * - tap pulse: every pressable element (`.press`: buttons, pills, links styled as buttons) sends a ring on press;
 * - list end: a scrollable list marked `data-elastic` bounces softly when it reaches its end.
 * The CSS does nothing with "reduce motion", so neither does this.
 */
export function Interactions() {
  useEffect(() => {
    const onPress = (event: PointerEvent) => {
      const target = (event.target as Element | null)?.closest(".press");
      if (target && !target.matches(":disabled,[aria-disabled='true']")) replay(target, "is-pulsing");
    };
    const lastEnd = new WeakMap<Element, number>();
    const onScroll = (event: Event) => {
      const el = event.target;
      if (!(el instanceof HTMLElement) || !el.hasAttribute("data-elastic")) return;
      const horizontal = el.scrollWidth > el.clientWidth;
      const atEnd = horizontal
        ? el.scrollLeft + el.clientWidth >= el.scrollWidth - 1
        : el.scrollTop + el.clientHeight >= el.scrollHeight - 1;
      const now = performance.now();
      if (atEnd && now - (lastEnd.get(el) ?? 0) > 700) {
        lastEnd.set(el, now);
        const last = el.lastElementChild;
        if (last) replay(last, "list-end-bounce");
      }
    };
    document.addEventListener("pointerdown", onPress, { passive: true });
    document.addEventListener("scroll", onScroll, { passive: true, capture: true });
    return () => {
      document.removeEventListener("pointerdown", onPress);
      document.removeEventListener("scroll", onScroll, { capture: true });
    };
  }, []);
  return null;
}
