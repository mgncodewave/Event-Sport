"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { edgeForWheel, nextPull, rubberBand, type Edge } from "@/lib/elastic";

/** Spring-back curve: overshoots a little past rest, then settles (the "elastic" feel). */
const SPRING = "transform 650ms cubic-bezier(0.34, 1.56, 0.64, 1)";
/** Wheel pause after which the page is considered released. */
const RELEASE_AFTER_MS = 90;

/** True when the element, or a parent, can still scroll by itself in the wheel direction (textarea, table...). */
function canConsume(target: EventTarget | null, dy: number): boolean {
  for (
    let node = target instanceof Element ? target : null;
    node && node !== document.body;
    node = node.parentElement
  ) {
    const { overflowY } = getComputedStyle(node);
    if ((overflowY === "auto" || overflowY === "scroll") && node.scrollHeight > node.clientHeight) {
      const atStart = node.scrollTop <= 0;
      const atEnd = node.scrollTop + node.clientHeight >= node.scrollHeight - 1;
      if (dy < 0 ? !atStart : !atEnd) return true;
    }
  }
  return false;
}

/**
 * Elastic page edges for the mouse wheel and touchpads on Windows, Linux and Android desktops: pulling past the top
 * or the bottom stretches the page a little, and it springs back. Phones, iOS and macOS already have a native stretch,
 * so they are left alone (doubling it would feel wrong, and the native pull-to-refresh stays). Nothing happens with
 * "reduce motion", while a dialog is open (scroll locked) or inside a scrollable zone. Transform only: no layout work.
 */
export function ElasticRoot({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (/Mac|iPhone|iPad|iPod/.test(navigator.userAgent)) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");

    let edge: Edge | null = null;
    let pull = 0;
    let timer: number | undefined;
    let frame = 0;

    const draw = () => {
      frame = 0;
      const offset = edge ? (edge === "top" ? 1 : -1) * rubberBand(pull) : 0;
      el.style.transition = "none";
      el.style.willChange = "transform";
      el.style.transform = `translate3d(0, ${offset.toFixed(1)}px, 0)`;
    };

    const rest = () => {
      el.style.transition = "";
      el.style.willChange = "";
      el.style.transform = "";
    };

    const release = () => {
      timer = undefined;
      edge = null;
      pull = 0;
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      el.style.transition = SPRING;
      el.style.transform = "translate3d(0, 0, 0)";
    };

    const onTransitionEnd = (event: TransitionEvent) => {
      if (event.target === el && edge === null) rest();
    };

    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey || reduce.matches || document.body.hasAttribute("data-scroll-locked")) return;
      const dy = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY;
      if (dy === 0 || canConsume(event.target, dy)) return;

      const root = document.documentElement;
      const atTop = window.scrollY <= 0;
      const atBottom = window.scrollY + window.innerHeight >= root.scrollHeight - 1;
      const target = edge ?? edgeForWheel(dy, atTop, atBottom);
      if (!target) return;

      edge = target;
      pull = nextPull(pull, target, dy);
      if (pull === 0) {
        edge = null;
        release();
        return;
      }
      if (!frame) frame = requestAnimationFrame(draw);
      window.clearTimeout(timer);
      timer = window.setTimeout(release, RELEASE_AFTER_MS);
    };

    window.addEventListener("wheel", onWheel, { passive: true });
    el.addEventListener("transitionend", onTransitionEnd);
    return () => {
      window.removeEventListener("wheel", onWheel);
      el.removeEventListener("transitionend", onTransitionEnd);
      window.clearTimeout(timer);
      if (frame) cancelAnimationFrame(frame);
      rest();
    };
  }, []);

  return <div ref={ref}>{children}</div>;
}
