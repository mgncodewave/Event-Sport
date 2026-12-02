"use client";

import { useEffect, useState, type ComponentPropsWithoutRef, type ElementType } from "react";
import { cn } from "@/lib/cn";

/** Becomes true once the first page of the visit is on screen: every page mounted after that comes from a navigation. */
let firstPageShown = false;

type Props<T extends ElementType> = { as?: T } & Omit<ComponentPropsWithoutRef<T>, "as">;

/**
 * Frame element of a page (`main` or the outer `div`). Pages mounted by a client navigation rise in with a short
 * fade (`.page-enter`); the page of the first load does not animate, so nothing is delayed on a slow connection and
 * accessibility checks never see half-faded text. Server pages stay server-rendered: only this element is a client
 * component, its children are passed through untouched.
 */
export function PageEnter<T extends ElementType = "div">({ as, className, children, ...rest }: Props<T>) {
  const [animate] = useState(() => firstPageShown);
  useEffect(() => {
    firstPageShown = true;
  }, []);
  const Tag: ElementType = as ?? "div";
  return (
    <Tag className={cn(className, animate && "page-enter")} {...rest}>
      {children}
    </Tag>
  );
}
